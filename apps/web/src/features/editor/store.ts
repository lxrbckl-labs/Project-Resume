/**
 * The editor's working state: the resume document being edited, what the server last told us
 * about it, and the save queue. One store per open resume; React reads it through `useEditor`.
 */
import type { Resume, ResumeData } from "@maiora/schema";
import { ApiFailure, api } from "@/lib/api";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Everything about the resume except the document itself. */
export type ResumeMeta = Omit<Resume, "data">;

export interface EditorState {
  meta: ResumeMeta;
  data: ResumeData;
  /** There are local changes the server does not have yet. */
  dirty: boolean;
  status: SaveStatus;
  /** The server holds a newer revision than the one these edits are based on. */
  conflict: boolean;
}

const SAVE_DELAY = 800;

function split(resume: Resume): { meta: ResumeMeta; data: ResumeData } {
  const { data, ...meta } = resume;
  return { meta, data };
}

export class EditorStore {
  private state: EditorState;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private inFlight: Promise<void> | null = null;
  /** Counts local changes, to tell whether more arrived while a save was in the air. */
  private version = 0;

  constructor(
    resume: Resume,
    private readonly onServerResume: (resume: Resume) => void,
  ) {
    this.state = {
      ...split(resume),
      dirty: false,
      status: "idle",
      conflict: false,
    };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): EditorState => this.state;

  get id(): string {
    return this.state.meta.id;
  }

  get readOnly(): boolean {
    return this.state.meta.trashedAt !== null;
  }

  private set(patch: Partial<EditorState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  /** Change the document. The preview follows at once; a save is scheduled. */
  change(recipe: (data: ResumeData) => ResumeData): void {
    if (this.readOnly) return;
    const data = recipe(this.state.data);
    if (data === this.state.data) return;
    this.version += 1;
    this.set({ data, dirty: true });
    this.schedule();
  }

  /** Replace everything with what the server has (after a restore, an undo, or "load latest"). */
  adopt(resume: Resume): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.version += 1;
    this.set({ ...split(resume), dirty: false, status: "idle", conflict: false });
  }

  /**
   * Take in a resume the server returned from a call that is not a save (rename, job posting,
   * a refetch). Local edits win over its document; without any, a newer revision is adopted.
   */
  sync(resume: Resume): void {
    const { meta } = split(resume);
    // An answer that was already out of date when it arrived (a refetch racing a save).
    if (resume.revision < this.state.meta.revision) return;
    if (resume.revision === this.state.meta.revision) {
      this.set({ meta });
      return;
    }
    // A save is in the air: this may be its own result seen early. Its answer settles it
    // (a 409 if someone else got there first).
    if (this.inFlight) return;
    if (!this.state.dirty) {
      this.adopt(resume);
      return;
    }
    this.set({ conflict: true });
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), SAVE_DELAY);
  }

  /** Save now if there is anything to save. Resolves when the server has everything (or refused). */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.inFlight) {
      this.inFlight = this.run().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  /** Saves one at a time until the server is level with the local document. */
  private async run(): Promise<void> {
    while (this.state.dirty && !this.state.conflict && !this.readOnly) {
      const version = this.version;
      this.set({ status: "saving" });
      try {
        const saved = await api.resumes.saveData(this.id, {
          data: this.state.data,
          expectedRevision: this.state.meta.revision,
        });
        const changedSince = this.version !== version;
        const { meta } = split(saved);
        this.set({
          meta,
          dirty: changedSince,
          conflict: false,
          status: changedSince ? "saving" : "saved",
        });
        this.onServerResume(saved);
      } catch (error) {
        if (error instanceof ApiFailure && error.status === 409) {
          this.set({ conflict: true, status: "idle" });
        } else {
          this.set({ status: "error" });
        }
        return;
      }
    }
  }
}

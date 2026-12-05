/** Helpers over the knowledge base tree: folder paths, children, and what was picked for upload. */
import type { KbFolder, KbKind } from "@resume/schema";

export const KIND_LABELS: Record<KbKind, string> = {
  experience: "Experience",
  education: "Education",
  project: "Project",
  skill: "Skill",
  achievement: "Achievement",
  certification: "Certification",
  profile: "Profile",
  document: "Document",
  note: "Note",
};

export interface FolderIndex {
  byId: Map<string, KbFolder>;
  /** Children by parent ID; the top level is under `null`. Sorted by name. */
  children: Map<string | null, KbFolder[]>;
  /** "Jobs / Acme" for a folder ID. */
  path: (id: string | null) => string;
  /** The folder and everything under it. */
  subtree: (id: string) => Set<string>;
  /** Every folder, parents before children, with its depth. */
  flat: Array<{ folder: KbFolder; depth: number }>;
}

export function indexFolders(folders: KbFolder[]): FolderIndex {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const children = new Map<string | null, KbFolder[]>();
  for (const folder of folders) {
    // A folder whose parent is missing is shown at the top level instead of vanishing.
    const parent = folder.parentId && byId.has(folder.parentId) ? folder.parentId : null;
    const list = children.get(parent) ?? [];
    list.push(folder);
    children.set(parent, list);
  }
  for (const list of children.values())
    list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const path = (id: string | null) => {
    const names: string[] = [];
    const seen = new Set<string>();
    let current = id ? byId.get(id) : undefined;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      names.unshift(current.name);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return names.join(" / ");
  };

  const subtree = (id: string) => {
    const found = new Set<string>();
    const walk = (current: string) => {
      if (found.has(current)) return;
      found.add(current);
      for (const child of children.get(current) ?? []) walk(child.id);
    };
    walk(id);
    return found;
  };

  const flat: FolderIndex["flat"] = [];
  const visit = (parent: string | null, depth: number) => {
    for (const folder of children.get(parent) ?? []) {
      flat.push({ folder, depth });
      visit(folder.id, depth + 1);
    }
  };
  visit(null, 0);

  return { byId, children, path, subtree, flat };
}

export interface PickedFile {
  file: File;
  /** Path relative to what was picked: "Jobs/Acme/notes.md", or the name for a loose file. */
  path: string;
}

export interface Picked {
  files: PickedFile[];
  /** Left out before sending (hidden files such as .DS_Store). */
  hidden: string[];
}

const isHidden = (path: string) => path.split("/").some((part) => part.startsWith("."));

function sort(all: PickedFile[]): Picked {
  const files: PickedFile[] = [];
  const hidden: string[] = [];
  for (const item of all) {
    if (isHidden(item.path)) hidden.push(item.path);
    else files.push(item);
  }
  return { files, hidden };
}

/** Files from an `<input type="file">` (with or without `webkitdirectory`). */
export function pickedFromInput(list: FileList | null): Picked {
  return sort(
    Array.from(list ?? []).map((file) => ({ file, path: file.webkitRelativePath || file.name })),
  );
}

function readAll(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  // readEntries hands back the directory in batches: call it until a batch is empty.
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const next = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) resolve(all);
        else {
          all.push(...batch);
          next();
        }
      }, reject);
    next();
  });
}

async function walk(entry: FileSystemEntry, prefix: string, out: PickedFile[]): Promise<void> {
  const path = prefix ? `${prefix}/${entry.name}` : entry.name;
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push({ file, path });
  } else if (entry.isDirectory) {
    const entries = await readAll((entry as FileSystemDirectoryEntry).createReader());
    for (const child of entries) await walk(child, path, out);
  }
}

/**
 * Everything in a drop: loose files and any number of folders, walked to the bottom. The entries
 * must be taken from the DataTransfer before the first `await` (it is emptied after the event),
 * so call this synchronously from the drop handler.
 */
export function pickedFromDrop(transfer: DataTransfer): Promise<Picked> {
  const entries: FileSystemEntry[] = [];
  const loose: File[] = [];
  for (const item of Array.from(transfer.items)) {
    if (item.kind !== "file") continue;
    const entry = typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null;
    if (entry) entries.push(entry);
    else {
      const file = item.getAsFile();
      if (file) loose.push(file);
    }
  }
  return (async () => {
    const out: PickedFile[] = loose.map((file) => ({ file, path: file.name }));
    for (const entry of entries) {
      try {
        await walk(entry, "", out);
      } catch {
        // An unreadable entry is left out; the rest still uploads.
      }
    }
    return sort(out);
  })();
}

export function hasFiles(event: { dataTransfer: DataTransfer | null }): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

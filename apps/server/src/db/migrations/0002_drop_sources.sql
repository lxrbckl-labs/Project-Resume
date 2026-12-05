-- Source tracing was removed: resumes no longer record which knowledge base entries an item came from.
ALTER TABLE resumes DROP COLUMN sources;
ALTER TABLE resume_versions DROP COLUMN sources;

-- Lesson files are compressed in the teacher's browser before upload.
-- Storage itself now also refuses anything above 25 MB (was 200 MB).
update storage.buckets set file_size_limit = 26214400 where id = 'lesson-resources';

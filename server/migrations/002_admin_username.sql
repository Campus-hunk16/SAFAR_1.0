-- Admin username for the separate admin login page (/admin/login).
-- Only administrators sign in with a username; travellers keep using their email.
ALTER TABLE users ADD COLUMN username VARCHAR(40);
CREATE UNIQUE INDEX users_username_key ON users (lower(username)) WHERE username IS NOT NULL;

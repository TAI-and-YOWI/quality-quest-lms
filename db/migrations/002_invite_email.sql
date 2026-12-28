-- When the join link was handed to the mail server, or why that failed.
ALTER TABLE invites ADD COLUMN mailed_at timestamptz;
ALTER TABLE invites ADD COLUMN mail_error text;

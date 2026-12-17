CREATE TABLE lists (id text PRIMARY KEY, name text NOT NULL);
CREATE TABLE todos (id text PRIMARY KEY DEFAULT gen_random_uuid()::text, list_id text NOT NULL REFERENCES lists, title text NOT NULL, completed int NOT NULL DEFAULT 0);
INSERT INTO lists VALUES ('a','Launch checklist'),('b','Design reviews'),('c','Team rituals');
INSERT INTO todos (list_id,title,completed) VALUES
('a','Publish release notes',0),('a','Record the walkthrough',0),('a','Check the staging build',1),
('b','Review empty states',0),('b','Check mobile layouts',1),
('c','Plan the next sprint',0),('c','Share weekly highlights',0);
CREATE PUBLICATION powersync FOR ALL TABLES;
CREATE DATABASE powersync_storage;

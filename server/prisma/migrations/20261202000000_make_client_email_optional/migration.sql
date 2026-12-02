-- Match the optional client billing email in the API and Prisma schema.
-- PostgreSQL's existing unique index still rejects duplicate non-null emails
-- within an organization while allowing multiple clients without an email.
ALTER TABLE "clients" ALTER COLUMN "email" DROP NOT NULL;

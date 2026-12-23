import { createFileRoute } from '@tanstack/react-router';
import { issueToken } from '@/library/token.server';

export const Route = createFileRoute('/token')({
  server: { handlers: { GET: issueToken } }
});

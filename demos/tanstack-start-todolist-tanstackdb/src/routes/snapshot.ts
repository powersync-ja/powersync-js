import { createFileRoute } from '@tanstack/react-router';
import { loadList } from '@/library/data.server';

export const Route = createFileRoute('/snapshot')({
  server: { handlers: { GET: ({ request }) => loadList(request) } }
});

import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import WifiIcon from '@mui/icons-material/Wifi';
import WifiOffIcon from '@mui/icons-material/SignalWifiOff';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Container,
  Fab,
  IconButton,
  Link,
  List,
  Stack,
  TextField,
  Toolbar,
  Typography
} from '@mui/material';
import type { TodoAction } from '@/library/TodoAction';
import { CreateTodoDialog } from './CreateTodoDialog';
import { ListItemWidget } from './ListItemWidget';
import { TodoItemWidget } from './TodoItemWidget';
import { useState, useEffect } from 'react';
import { useDbClient, useLiveQuery } from '@tanstack/react-db';
import { createSystem } from '@/library/powersync/PowerSync';

export type TodoListsProps = { mode?: string; hold: boolean };

export function TodoListsWidget({ mode: requestedMode, hold }: TodoListsProps) {
  const mode = requestedMode === 'on-demand' ? 'on-demand' : 'eager';
  const db = useDbClient();
  const [{ client, resume, listsQuery, tasks }] = useState(() => createSystem(mode, hold));
  const [id, setListId] = useState('a');
  const [paused, setPaused] = useState(hold);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reads, setReads] = useState(0);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const lists = useLiveQuery(listsQuery).data ?? [];
  const rows = useLiveQuery(tasks(id)).data ?? [];

  useEffect(() => {
    const update = () => setStatus(client.status.state);
    const unsubscribe = client.subscribeStatus(update);
    update();
    return unsubscribe;
  }, [client]);
  const live = status === 'ready';
  function syncStatus() {
    if (!status) return 'PowerSync SSR';
    if (paused) return 'Sync paused';
    if (live) return 'PowerSync live';
    return status === 'retrying' ? 'Retrying sync' : 'Connecting…';
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function openList(next: string) {
    run(async () => {
      if (!live && next !== id) {
        const response = await fetch('/snapshot?' + new URLSearchParams({ id: next, mode }));
        if (!response.ok) throw Error('Could not load list');
        const state = await response.json();
        if (client.status.state !== 'ready') db.hydrate(state);
        setReads((n) => n + 1);
      }
      setListId(next);
      setSearch('');
    });
  }

  function write(body: TodoAction) {
    run(async () => {
      const response = await fetch('/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!response.ok) throw Error('Write failed');
      setCreating(false);
    });
  }

  const current = lists.find((list) => list.id === id);
  const canEdit = live && !busy;
  return (
    <>
      <AppBar position="static">
        <Toolbar>
          {current && (
            <IconButton
              color="inherit"
              edge="start"
              aria-label="Back to lists"
              disabled={busy}
              onClick={() => setListId('')}
              sx={{ mr: 1 }}
            >
              <ArrowBackIcon />
            </IconButton>
          )}
          <Typography variant="h6" component="h1" noWrap sx={{ flex: 1 }}>
            {current ? `Todo List: ${current.name}` : 'Todo Lists'}
          </Typography>
          <Stack direction="row" alignItems="center" spacing={1}>
            {live ? <WifiIcon color="primary" /> : <WifiOffIcon />}
            <Typography variant="body2" role="status">
              {syncStatus()}
            </Typography>
          </Stack>
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth="md" sx={{ py: 2, pb: 12 }}>
        {!live && (
          <Alert
            severity="info"
            action={
              paused && (
                <Button
                  size="small"
                  disabled={!status}
                  onClick={() => {
                    resume();
                    setPaused(false);
                  }}
                >
                  Start sync
                </Button>
              )
            }
          >
            {status === 'retrying'
              ? 'Sync interrupted. This demo pauses editing until PowerSync reconnects.'
              : 'You’re viewing server-rendered data. Editing is disabled until PowerSync syncs the lists and tasks.'}
          </Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {current ? (
          <List aria-label="Tasks">
            {rows.length === 0 && <Typography color="text.secondary">No tasks yet.</Typography>}
            {[...rows]
              .sort((a, b) => a.title.localeCompare(b.title))
              .map((task) => (
                <TodoItemWidget
                  key={task.id}
                  description={task.title}
                  isComplete={!!task.completed}
                  disabled={!canEdit}
                  onToggle={() => write({ type: 'toggleTodo', id: task.id })}
                  onDelete={() => write({ type: 'deleteTodo', id: task.id })}
                />
              ))}
          </List>
        ) : (
          <>
            <TextField
              margin="normal"
              size="small"
              fullWidth
              label="Search lists"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <List aria-label="Todo lists">
              {[...lists]
                .sort((a, b) => a.name.localeCompare(b.name))
                .filter((list) => list.name.toLowerCase().includes(search.toLowerCase()))
                .map((list) => (
                  <ListItemWidget
                    key={list.id}
                    title={list.name}
                    total={list.total_tasks}
                    completed={list.completed_tasks ?? 0}
                    busy={busy}
                    canEdit={canEdit}
                    onOpen={() => openList(list.id)}
                    onDelete={() => {
                      if (window.confirm(`Delete ${list.name} and all its tasks?`))
                        write({ type: 'deleteList', id: list.id });
                    }}
                  />
                ))}
            </List>
          </>
        )}
        <Box component="footer" sx={{ color: 'text.secondary', typography: 'body2' }}>
          PowerSync In-Memory Collection · TanStack Start · {mode} sync · Server snapshots after hydration <b>{reads}</b>
          <Stack direction="row" spacing={2} sx={{ mt: 1 }}>
            <Link href={mode === 'eager' ? '/?hold=1' : '/?mode=on-demand&hold=1'}>Restart paused</Link>
            <Link href={mode === 'eager' ? '/?mode=on-demand&hold=1' : '/?hold=1'}>
              Try {mode === 'eager' ? 'on-demand' : 'eager'}
            </Link>
          </Stack>
        </Box>
        <Fab
          color="primary"
          aria-label={current ? 'Add task' : 'Add list'}
          disabled={!canEdit}
          onClick={() => setCreating(true)}
          sx={{ position: 'fixed', right: 20, bottom: 20 }}
        >
          <AddIcon />
        </Fab>
        {creating && (
          <CreateTodoDialog
            list={!current}
            disabled={!canEdit}
            onClose={() => setCreating(false)}
            onCreate={(value) =>
              write(current ? { type: 'createTodo', title: value, listId: id } : { type: 'createList', name: value })
            }
          />
        )}
      </Container>
    </>
  );
}

import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';

type CreateTodoDialogProps = {
  list: boolean;
  disabled: boolean;
  onClose: () => void;
  onCreate: (value: string) => void;
};

export function CreateTodoDialog({ list, disabled, onClose, onCreate }: CreateTodoDialogProps) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get('name')).trim();
          if (value && !disabled) onCreate(value);
        }}
      >
        <DialogTitle>{list ? 'Create Todo List' : 'Create Todo Item'}</DialogTitle>
        <DialogContent>
          <TextField
            name="name"
            required
            autoFocus
            fullWidth
            margin="dense"
            label={list ? 'List Name' : 'Task Name'}
            slotProps={{ htmlInput: { maxLength: 120, pattern: '.*\\S.*' } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button disabled={disabled} type="submit">
            Create
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

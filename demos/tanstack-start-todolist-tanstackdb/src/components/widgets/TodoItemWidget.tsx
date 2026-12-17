import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { Checkbox, IconButton, ListItem, ListItemText, Paper } from '@mui/material';

type TodoItemWidgetProps = {
  description: string;
  isComplete: boolean;
  disabled: boolean;
  onToggle: () => void;
  onDelete: () => void;
};

export function TodoItemWidget({ description, isComplete, disabled, onToggle, onDelete }: TodoItemWidgetProps) {
  return (
    <ListItem disablePadding sx={{ mb: 1.25 }}>
      <Paper sx={{ display: 'flex', alignItems: 'center', width: '100%' }}>
        <ListItemText disableTypography sx={{ m: 0, minWidth: 0 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 10,
              cursor: disabled ? 'default' : 'pointer',
              overflowWrap: 'anywhere'
            }}
          >
            <Checkbox checked={isComplete} disabled={disabled} onChange={onToggle} />
            {description}
          </label>
        </ListItemText>
        <IconButton aria-label={`Delete task ${description}`} disabled={disabled} onClick={onDelete} sx={{ mr: 1 }}>
          <DeleteIcon />
        </IconButton>
      </Paper>
    </ListItem>
  );
}

import ListIcon from '@mui/icons-material/ListAltOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import RightIcon from '@mui/icons-material/ArrowRightAlt';
import { Avatar, IconButton, ListItem, ListItemAvatar, ListItemButton, ListItemText, Paper } from '@mui/material';

type ListItemWidgetProps = {
  title: string;
  total: number;
  completed: number;
  busy: boolean;
  canEdit: boolean;
  onOpen: () => void;
  onDelete: () => void;
};

export function ListItemWidget({ title, total, completed, busy, canEdit, onOpen, onDelete }: ListItemWidgetProps) {
  return (
    <ListItem component="li" disablePadding sx={{ mb: 1.25 }}>
      <Paper sx={{ display: 'flex', alignItems: 'center', width: '100%' }}>
        <ListItemButton disabled={busy} onClick={onOpen} sx={{ minWidth: 0 }}>
          <ListItemAvatar>
            <Avatar>
              <ListIcon />
            </Avatar>
          </ListItemAvatar>
          <ListItemText
            sx={{ overflowWrap: 'anywhere' }}
            primary={title}
            secondary={`${total - completed} pending, ${completed} completed`}
          />
          <RightIcon />
        </ListItemButton>
        <IconButton aria-label={`Delete list ${title}`} disabled={!canEdit} onClick={onDelete} sx={{ mr: 1 }}>
          <DeleteIcon />
        </IconButton>
      </Paper>
    </ListItem>
  );
}

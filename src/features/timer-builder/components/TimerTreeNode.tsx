import {
  ArrowDownward as MoveDownIcon,
  ArrowUpward as MoveUpIcon,
  Balance as EqualIcon,
  ChevronRight as CollapsedIcon,
  ContentCopy as DuplicateIcon,
  DeleteOutlined as RemoveSubsIcon,
  Edit as EditIcon,
  ExpandMore as ExpandedIcon,
  MoreVert as MoreIcon,
  NotificationsActive as AlarmOnIcon,
  NotificationsOff as AlarmOffIcon,
} from '@mui/icons-material';
import {
  Box,
  Chip,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { useState } from 'react';
import type { DisplayFormat, TimerNode } from '../../../models/types';
import { formatDuration } from '../../../utils/duration.utils';
import { canDivide, formatNumberPath } from '../../../utils/tree.utils';
import { allocationOf } from '../../../utils/validation.utils';

export interface TimerTreeNodeProps {
  node: TimerNode;
  path: number[];
  parentDurationMs: number;
  siblingIndex: number;
  siblingCount: number;
  displayFormat: DisplayFormat;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
  onDivide: (node: TimerNode, parts: 1 | 2 | 3 | 4) => void;
  onEdit: (node: TimerNode, path: number[], parentDurationMs: number | null, siblingCount: number) => void;
  onDuplicate: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onResetEqual: (id: string) => void;
  onRemoveSubdivisions: (node: TimerNode) => void;
}

export function TimerTreeNode({
  node,
  path,
  parentDurationMs,
  siblingIndex,
  siblingCount,
  displayFormat,
  collapsedIds,
  onToggleCollapse,
  onDivide,
  onEdit,
  onDuplicate,
  onMove,
  onResetEqual,
  onRemoveSubdivisions,
}: TimerTreeNodeProps) {
  const theme = useTheme();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const isRoot = path.length === 0;
  const hasChildren = node.children.length > 0;
  const isCollapsed = collapsedIds.has(node.id);
  const pathLabel = formatNumberPath(path);
  const currentDivision: 1 | 2 | 3 | 4 = hasChildren ? (Math.min(4, node.children.length) as 1 | 2 | 3 | 4) : 1;

  const percentage =
    parentDurationMs > 0 ? Math.round((node.durationMs / parentDurationMs) * 100) : 100;

  const allocation = hasChildren ? allocationOf(node) : null;
  const hasAllocationIssue = allocation !== null && allocation.deltaMs !== 0;

  const alarmActive = node.alarm.warningEnabled || node.alarm.completionEnabled;
  const alarmSummary = alarmActive
    ? [
        node.alarm.warningEnabled ? `Warn ${formatDuration(node.alarm.warningBeforeMs)}` : null,
        node.alarm.completionEnabled ? 'End chime' : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : hasChildren
      ? 'Parent alarms off'
      : 'Alarms off';

  return (
    <Box sx={{ position: 'relative' }}>
      <Paper
        sx={{
          p: { xs: 1.25, sm: 1.5 },
          mb: 1,
          borderRadius: 2.5,
          borderColor: hasAllocationIssue ? 'error.main' : 'divider',
          bgcolor: isRoot
            ? theme.palette.mode === 'dark'
              ? 'rgba(79, 70, 229, 0.12)'
              : 'rgba(79, 70, 229, 0.04)'
            : 'background.paper',
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.25}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
          }}
        >
          {/* Left side: expand + number + name + metadata */}
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flexGrow: 1 }}>
            {hasChildren ? (
              <IconButton
                size="small"
                onClick={() => onToggleCollapse(node.id)}
                aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
              >
                {isCollapsed ? <CollapsedIcon fontSize="small" /> : <ExpandedIcon fontSize="small" />}
              </IconButton>
            ) : (
              <Box sx={{ width: 28, flexShrink: 0 }} />
            )}

            <Chip
              label={pathLabel}
              size="small"
              color={isRoot ? 'primary' : 'default'}
              sx={{
                fontWeight: 700,
                minWidth: 36,
                height: 24,
                fontSize: 12,
                flexShrink: 0,
              }}
            />

            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ fontWeight: isRoot ? 700 : 600, maxWidth: { xs: 200, sm: 260, md: 320 } }}
                >
                  {node.name}
                </Typography>

                <Chip
                  size="small"
                  label={formatDuration(node.durationMs, displayFormat)}
                  variant="outlined"
                  color={hasAllocationIssue ? 'error' : 'primary'}
                  sx={{ height: 22, fontSize: 12, fontVariantNumeric: 'tabular-nums' }}
                />

                {!isRoot && (
                  <Typography variant="caption" color="text.secondary">
                    {percentage}%
                  </Typography>
                )}

                {hasChildren && (
                  <Chip
                    size="small"
                    label={`${node.children.length} sub`}
                    sx={{ height: 22, fontSize: 11 }}
                  />
                )}
              </Stack>

              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.4, flexWrap: 'wrap' }} useFlexGap>
                <Stack direction="row" spacing={0.4} sx={{ alignItems: 'center' }}>
                  {alarmActive ? (
                    <AlarmOnIcon sx={{ fontSize: 14, color: 'secondary.main' }} />
                  ) : (
                    <AlarmOffIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
                  )}
                  <Typography variant="caption" color="text.secondary">
                    {alarmSummary}
                  </Typography>
                </Stack>

                {allocation && (
                  <Typography
                    variant="caption"
                    color={
                      allocation.deltaMs === 0
                        ? 'success.main'
                        : allocation.deltaMs > 0
                          ? 'warning.main'
                          : 'error.main'
                    }
                    sx={{ fontWeight: allocation.deltaMs !== 0 ? 600 : 400 }}
                  >
                    {allocation.deltaMs === 0
                      ? `Allocated: ${formatDuration(allocation.allocatedMs, displayFormat)}`
                      : allocation.deltaMs > 0
                        ? `Unallocated: ${formatDuration(allocation.deltaMs, displayFormat)}`
                        : `Overallocated: ${formatDuration(-allocation.deltaMs, displayFormat)}`}
                  </Typography>
                )}
              </Stack>
            </Box>
          </Stack>

          {/* Right side: division selector + edit + more menu */}
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}
          >
            <Stack
              direction="row"
              spacing={0.25}
              role="group"
              aria-label={`Divide ${node.name}`}
              sx={{
                p: 0.25,
                borderRadius: 2,
                border: `1px solid ${theme.palette.divider}`,
                bgcolor: 'action.hover',
              }}
            >
              {([1, 2, 3, 4] as const).map((parts) => {
                const selected = currentDivision === parts;
                const enabled = canDivide(node.durationMs, parts);
                return (
                  <Tooltip
                    key={parts}
                    title={
                      parts === 1
                        ? 'Keep undivided (1 section)'
                        : `Divide into ${parts} equal sections`
                    }
                  >
                    <span>
                      <IconButton
                        size="small"
                        disabled={!enabled}
                        onClick={() => {
                          if (!selected) onDivide(node, parts);
                        }}
                        aria-label={`Divide ${node.name} into ${parts} ${parts === 1 ? 'section' : 'sections'}`}
                        sx={{
                          width: 26,
                          height: 26,
                          fontSize: 12,
                          fontWeight: 700,
                          borderRadius: 1.5,
                          bgcolor: selected ? 'primary.main' : 'transparent',
                          color: selected ? 'primary.contrastText' : 'text.secondary',
                          '&:hover': {
                            bgcolor: selected ? 'primary.dark' : 'action.selected',
                          },
                        }}
                      >
                        {parts}
                      </IconButton>
                    </span>
                  </Tooltip>
                );
              })}
            </Stack>

            <Tooltip title="Edit name, duration & alarms">
              <IconButton
                size="small"
                onClick={() => onEdit(node, path, isRoot ? null : parentDurationMs, siblingCount)}
                aria-label={`Edit ${node.name}`}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Tooltip title="More actions">
              <IconButton
                size="small"
                onClick={(e) => setMenuAnchor(e.currentTarget)}
                aria-label={`More actions for ${node.name}`}
              >
                <MoreIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Paper>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem
          onClick={() => {
            setMenuAnchor(null);
            onEdit(node, path, isRoot ? null : parentDurationMs, siblingCount);
          }}
        >
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Edit Section &amp; Alarms</ListItemText>
        </MenuItem>

        {!isRoot && (
          <MenuItem
            disabled={siblingCount >= 4}
            onClick={() => {
              setMenuAnchor(null);
              onDuplicate(node.id);
            }}
          >
            <ListItemIcon>
              <DuplicateIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Duplicate Section</ListItemText>
          </MenuItem>
        )}

        {!isRoot && (
          <MenuItem
            disabled={siblingIndex === 0}
            onClick={() => {
              setMenuAnchor(null);
              onMove(node.id, -1);
            }}
          >
            <ListItemIcon>
              <MoveUpIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Move Up</ListItemText>
          </MenuItem>
        )}

        {!isRoot && (
          <MenuItem
            disabled={siblingIndex >= siblingCount - 1}
            onClick={() => {
              setMenuAnchor(null);
              onMove(node.id, 1);
            }}
          >
            <ListItemIcon>
              <MoveDownIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Move Down</ListItemText>
          </MenuItem>
        )}

        {hasChildren && (
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              onResetEqual(node.id);
            }}
          >
            <ListItemIcon>
              <EqualIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Reset Children to Equal</ListItemText>
          </MenuItem>
        )}

        {hasChildren && (
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              onRemoveSubdivisions(node);
            }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'error.main' }}>
              <RemoveSubsIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Remove Subdivisions</ListItemText>
          </MenuItem>
        )}
      </Menu>

      {/* Recursive Children with Indentation and Connecting Lines */}
      {hasChildren && !isCollapsed && (
        <Box
          sx={{
            pl: { xs: 1.75, sm: 2.75 },
            ml: { xs: 1, sm: 1.5 },
            borderLeft: `2px solid ${theme.palette.divider}`,
          }}
        >
          {node.children.map((child, idx) => (
            <TimerTreeNode
              key={child.id}
              node={child}
              path={[...path, idx + 1]}
              parentDurationMs={node.durationMs}
              siblingIndex={idx}
              siblingCount={node.children.length}
              displayFormat={displayFormat}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
              onDivide={onDivide}
              onEdit={onEdit}
              onDuplicate={onDuplicate}
              onMove={onMove}
              onResetEqual={onResetEqual}
              onRemoveSubdivisions={onRemoveSubdivisions}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

import React from 'react';
import {
  LayoutDashboard, FileCode, Globe,
  GitBranch, GitMerge, BookOpen, ClipboardList, Clapperboard, FolderOpen,
  Container, Ship, Activity, Bot, Settings, ListChecks, Workflow,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { Logo, LogoMark } from '@/components/Logo';
import { cn } from '@/lib/utils';
import { useNavigationStore, NAV_ITEMS, type ViewId } from '@/stores/navigation';

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  LayoutDashboard, FileCode, Globe,
  GitBranch, GitMerge, BookOpen, ClipboardList, Clapperboard, FolderOpen,
  Container, Ship, Activity, Bot, Settings, ListChecks, Workflow,
};

export function Sidebar() {
  const { activeView, setActiveView, sidebarCollapsed, toggleSidebar } = useNavigationStore();

  const groups = NAV_ITEMS.reduce<Record<string, typeof NAV_ITEMS>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  return (
    <aside
      className={cn(
        'flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-200',
        sidebarCollapsed ? 'w-14' : 'w-56',
      )}
    >
      <div className={cn('flex h-12 items-center border-b border-sidebar-border px-3', sidebarCollapsed ? 'justify-center' : 'justify-between')}>
        {!sidebarCollapsed && <Logo className="h-7 w-auto" />}
        <button
          onClick={toggleSidebar}
          className="group flex shrink-0 items-center justify-center rounded p-1 hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            // The mark, and the arrow in its place while the button is hovered or focused.
            <span className="flex h-7 w-7 items-center justify-center">
              <LogoMark className="h-7 w-7 group-hover:hidden group-focus-visible:hidden" />
              <ChevronRight size={16} className="hidden group-hover:block group-focus-visible:block" />
            </span>
          ) : (
            <ChevronLeft size={16} />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-2">
        {Object.entries(groups).map(([group, items]) => (
          <div key={group} className="mb-2">
            {!sidebarCollapsed && (
              <div className="px-3 py-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {group}
              </div>
            )}
            {items.map((item) => {
              const Icon = ICON_MAP[item.icon];
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  title={item.label}
                  aria-current={activeView === item.id ? 'page' : undefined}
                  className={cn(
                    'relative flex w-full items-center gap-3 px-3 py-1.5 text-sm transition-colors',
                    'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    activeView === item.id && 'bg-sidebar-accent text-sidebar-accent-foreground font-medium',
                    sidebarCollapsed && 'justify-center',
                  )}
                >
                  {activeView === item.id && <span aria-hidden data-testid="active-marker" className="absolute inset-y-0 left-0 w-[3px] bg-ring" />}
                  {Icon && <Icon className="h-4 w-4 shrink-0" />}
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

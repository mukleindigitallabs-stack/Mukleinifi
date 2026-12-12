import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { MENU, type BadgeTone, type SidebarSection } from '../config/sidebarMenu';

const SIDEBAR_STORAGE_KEY = 'mukleinifi_sidebar_sections_v1';

export interface SidebarProps {
  /** Controlled active route id */
  activeId: string;
  /** Callback fired when any menu item is selected */
  onNavigate: (id: string) => void;
  /** Dynamic badge count overrides keyed by item id */
  counts?: Partial<Record<string, number>>;
  /** Mobile drawer open state (<1024px) */
  mobileOpen?: boolean;
  /** Callback to close mobile drawer on overlay tap, close button, or navigation */
  onMobileClose?: () => void;
  /** Optional custom menu config; defaults to Mukleinifi MENU */
  sections?: SidebarSection[];
  /** Optional footer slot (e.g. operator workspace card) */
  footer?: React.ReactNode;
}

/** Build initial expanded map with all collapsible sections open by default */
function getInitialSectionState(sections: SidebarSection[]): Record<string, boolean> {
  const defaults: Record<string, boolean> = {};
  sections.forEach((sec) => {
    if (sec.title) defaults[sec.id] = true;
  });

  try {
    const raw = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Record<string, boolean>;
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

/** Map item tone to accessible semantic badge styling */
function getBadgeClasses(tone: BadgeTone = 'default', isActive: boolean): string {
  if (tone === 'danger') {
    return 'bg-red-500/20 text-red-200 ring-1 ring-inset ring-red-400/30';
  }
  if (tone === 'warning') {
    return 'bg-amber-500/20 text-amber-200 ring-1 ring-inset ring-amber-400/30';
  }
  return isActive
    ? 'bg-white/20 text-white'
    : 'bg-white/10 text-slate-300';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeId,
  onNavigate,
  counts,
  mobileOpen = false,
  onMobileClose,
  sections = MENU,
  footer,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    getInitialSectionState(sections),
  );
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  // Persist section expand/collapse preferences to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify(expanded));
    } catch {
      // Ignore storage quota errors
    }
  }, [expanded]);

  // Keep the section containing activeId expanded and smoothly scrolled into view
  useEffect(() => {
    const parentSection = sections.find(
      (sec) => sec.title && sec.items.some((item) => item.id === activeId),
    );
    if (parentSection && expanded[parentSection.id] === false) {
      setExpanded((prev) => ({ ...prev, [parentSection.id]: true }));
    }
  }, [activeId, expanded, sections]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeId]);

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!mobileOpen || !onMobileClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMobileClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onMobileClose]);

  const toggleSection = (sectionId: string) => {
    setExpanded((prev) => ({
      ...prev,
      [sectionId]: !(prev[sectionId] ?? true),
    }));
  };

  const handleSelectItem = (id: string) => {
    onNavigate(id);
    onMobileClose?.();
  };

  const sidebarContent = (
    <div className="flex h-full w-[300px] flex-col bg-navy-900 text-slate-100 border-r border-navy-800">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <img
          src="/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png"
          alt="Mukleinifi Hotspot Billing"
          className="h-9 w-auto object-contain"
          referrerPolicy="no-referrer"
        />
        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:hidden"
            aria-label="Close navigation drawer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Independent Smooth Scrollable Nav Landmark with Hidden Scrollbar */}
      <nav
        aria-label="Main navigation"
        className="flex-1 overflow-y-auto scroll-smooth px-3 py-4 space-y-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {sections.map((section) => {
          const hasHeader = Boolean(section.title);
          const isOpen = hasHeader ? (expanded[section.id] ?? true) : true;
          const panelId = `sidebar-section-${section.id}`;

          return (
            <div key={section.id} className="space-y-1">
              {hasHeader && (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleSection(section.id)}
                  className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 transition-colors"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-out ${
                      isOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              )}

              {/* Smooth ~200ms collapsible container via CSS grid-template-rows */}
              <div
                id={panelId}
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                  isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <ul className="space-y-0.5 py-0.5">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeId === item.id;
                      const resolvedCount =
                        counts && counts[item.id] !== undefined ? counts[item.id] : item.badge;
                      const showBadge = resolvedCount !== undefined;

                      return (
                        <li key={item.id}>
                          <button
                            ref={isActive ? activeItemRef : undefined}
                            type="button"
                            onClick={() => handleSelectItem(item.id)}
                            aria-current={isActive ? 'page' : undefined}
                            tabIndex={isOpen ? 0 : -1}
                            className={`group flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 whitespace-nowrap ${
                              isActive
                                ? 'bg-teal-brand text-white'
                                : 'text-slate-300 hover:bg-white/8 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>

                            {showBadge && (
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none ${getBadgeClasses(
                                  item.tone,
                                  isActive,
                                )}`}
                              >
                                {resolvedCount}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Optional Footer Slot */}
      {footer && <div className="shrink-0 border-t border-white/10 p-4">{footer}</div>}
    </div>
  );

  return (
    <>
      {/* Desktop fixed 300px sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[300px]">
        {sidebarContent}
      </aside>

      {/* Mobile off-canvas drawer (<1024px) */}
      <div
        className={`no-print fixed inset-0 z-50 lg:hidden transition-opacity duration-200 ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!mobileOpen}
      >
        {/* Dark overlay — close on tap outside */}
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          onClick={onMobileClose}
        />

        <aside
          className={`relative z-10 h-full w-[300px] max-w-[85vw] transform transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  );
};

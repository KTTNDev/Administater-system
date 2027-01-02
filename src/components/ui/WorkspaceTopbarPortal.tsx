'use client';

import {useEffect, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export const WORKSPACE_TOPBAR_PORTAL_ID = 'workspace-topbar-center';

/**
 * Portals contextual module controls (title, back button, tabs, primary actions)
 * directly into the main application Topbar, eliminating redundant 2nd-tier headers.
 */
export function WorkspaceTopbarPortal({
  children,
  hideModuleTitle = true,
}: {
  children: ReactNode;
  /** When true, hides the generic static module name on the left of the Topbar */
  hideModuleTitle?: boolean;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.getElementById(WORKSPACE_TOPBAR_PORTAL_ID);
    if (!el) return;
    setHost(el);
    const topbar = el.closest('header.topbar');
    if (topbar) {
      topbar.setAttribute('data-topbar-context', hideModuleTitle ? 'full' : 'inline');
    }
    return () => {
      if (topbar) {
        topbar.removeAttribute('data-topbar-context');
      }
    };
  }, [hideModuleTitle]);

  if (!host) return null;
  return createPortal(children, host);
}

import 'server-only';
import type {Browser} from 'playwright';
import {getEffectiveConcurrency, isLowSpecHost, launchLeanChromium} from './chromium-launcher';
import type {Draft} from './document';
import {renderDraftWithBrowser} from './pdf';
import {renderWordWithBrowser} from './word';

export interface SharedMirrorRenderer {
  renderWord: (draft: Draft) => Promise<Buffer>;
  renderPdf: (draft: Draft) => Promise<Buffer>;
  close: () => Promise<void>;
}

/**
 * Launches at most ONE headless Chromium browser lazily for an entire mirror sync batch
 * (0 browser launches when all files are skipped as unchanged), cutting sync time by 5x-10x.
 */
export function createSharedMirrorRenderer(): SharedMirrorRenderer {
  let browserPromise: Promise<Browser> | null = null;
  let launchedBrowser: Browser | null = null;

  const getBrowser = async (): Promise<Browser> => {
    if (!browserPromise) {
      browserPromise = launchLeanChromium().then(b => {
        launchedBrowser = b;
        return b;
      });
    }
    return browserPromise;
  };

  let lowSpecChain: Promise<unknown> = Promise.resolve();
  const runJob = <T>(fn: () => Promise<T>): Promise<T> => {
    if (!isLowSpecHost()) return fn();
    const next = lowSpecChain.then(fn, fn);
    lowSpecChain = next.catch(() => {});
    return next;
  };

  return {
    renderWord: async (draft: Draft) =>
      runJob(async () => {
        const browser = await getBrowser();
        return renderWordWithBrowser(browser, draft);
      }),
    renderPdf: async (draft: Draft) =>
      runJob(async () => {
        const browser = await getBrowser();
        return renderDraftWithBrowser(browser, draft);
      }),
    close: async () => {
      if (launchedBrowser) {
        try {
          await launchedBrowser.close();
        } catch {
          // ignore
        }
        launchedBrowser = null;
        browserPromise = null;
      }
    },
  };
}

/** Runs async worker over items with bounded concurrency (default 3 tabs in parallel). */
export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const limit = Math.max(1, Math.min(getEffectiveConcurrency(concurrency), items.length || 1));
  let cursor = 0;
  const runners = Array.from({length: limit}, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]!, idx);
    }
  });
  await Promise.all(runners);
}

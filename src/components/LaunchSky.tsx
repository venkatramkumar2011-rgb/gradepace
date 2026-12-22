import { Loader2 } from "lucide-react";

/**
 * The sky from the launch picture, over the whole screen, until there's something to show.
 * Opening the app is then one sky from the first moment.
 */
export function LaunchSky() {
  return (
    <div className="launch-sky flex flex-col items-center justify-center gap-6 px-5" aria-busy="true">
      <Loader2 className="launch-wait size-6 text-ink" aria-label="Loading" />
      {/* Pure CSS: appears after 8s even if the page's JavaScript never starts. */}
      <div className="stuck-hint max-w-md rounded-3xl bg-paper px-5 py-4 text-sm text-ink">
        <p className="font-medium">Still loading? The page didn&apos;t start properly.</p>
        {process.env.NODE_ENV === "production" ? (
          <p className="mt-2">
            Refresh the page. If it keeps happening, check that your browser isn&apos;t blocking
            scripts for this site, or try another browser.
          </p>
        ) : (
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Make sure the address bar says exactly <code className="font-mono">localhost</code>{" "}
              (for example <code className="font-mono">http://localhost:3000</code>), not a number
              like 127.0.0.1 or 192.168…
            </li>
            <li>
              Stop the app with Ctrl+C, delete the <code className="font-mono">.next</code> folder,
              run <code className="font-mono">npm run dev</code> again and hard-refresh.
            </li>
            <li>
              Still stuck? Run <code className="font-mono">npm run local</code> instead, then open{" "}
              <code className="font-mono">http://localhost:3000</code>.
            </li>
          </ol>
        )}
        <p className="mt-2">Your classes are safe. They show up as soon as the page starts.</p>
      </div>
    </div>
  );
}

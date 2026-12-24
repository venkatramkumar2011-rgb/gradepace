import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy · GradePace" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="December 24, 2026">
      <p>
        GradePace helps you track your grades and plan study time. This page explains what it stores,
        why, and how to remove it. In short: it keeps only what it needs to work, never sells or shares
        your data for advertising, and you can delete everything yourself.
      </p>

      <h2>What GradePace stores</h2>
      <ul>
        <li><b>Your account:</b> your email address and your password, stored only as a scrambled hash (scrypt) that can&apos;t be turned back into the password. A one-time recovery code is stored the same way.</li>
        <li><b>Your courses:</b> the classes, grading categories, assignments, scores and settings you add or import.</li>
        <li><b>Your name</b> (only if you add one): what GradePace calls you, and what friends see in a study room you join. Any name works, and you can change or clear it.</li>
        <li><b>Study rooms</b> (only if you join one): the people in the room see your name and your focus timer, never your email or grades. A room is deleted 12 hours after it&apos;s last used.</li>
        <li><b>Your Canvas connection</b> (only if you connect Canvas): your school&apos;s Canvas address and your Canvas access token, encrypted. GradePace uses it only to read your courses, assignments and grades, and never changes anything in Canvas.</li>
        <li><b>Your Google, Apple or Outlook calendar</b> (only if you connect one): its private address, encrypted. GradePace uses it only to read your events and show them to you while you&apos;re signed in; it doesn&apos;t keep a copy of the events on its server and never changes anything in your calendar. A copy of the events is kept in your browser for offline use and removed when you sign out.</li>
        <li><b>Changes that haven&apos;t been sent yet:</b> if you make changes offline and your sign-in runs out, they stay in your browser until you sign back in. Signing out yourself removes them.</li>
        <li><b>Grade alerts</b> (only if you turn them on): a notification address from your phone or browser, which courses to watch, and the last grades seen, so it can tell what&apos;s new.</li>
        <li><b>A sign-in cookie</b> that keeps you signed in for up to 30 days. There are no advertising or tracking cookies.</li>
      </ul>
      <p>
        If you use GradePace without an account, everything stays in your own browser and nothing about
        your courses is sent to GradePace&apos;s servers. A study room is the one exception: it shares your name and timer.
      </p>

      <h2>Who else handles it</h2>
      <ul>
        <li><b>Hosting and storage:</b> the app runs on Vercel and keeps data in an Upstash database.</li>
        <li><b>Your school&apos;s Canvas:</b> requests go only to the Canvas address you enter.</li>
        <li><b>Your calendar service:</b> if you connect a calendar, GradePace&apos;s server fetches it from Google, Apple or Microsoft using the address you gave.</li>
        <li><b>Notifications:</b> alerts are delivered through your device&apos;s push service (Apple, Google or Mozilla), encrypted so only your device can read them.</li>
        <li><b>AI syllabus reading</b> (optional, when available): if you import a syllabus while signed in, its text is sent to Anthropic&apos;s Claude to be read.</li>
      </ul>
      <p>GradePace doesn&apos;t sell your data or use it for advertising.</p>

      <h2>Keeping it safe</h2>
      <p>
        Connections use HTTPS. Passwords and recovery codes are hashed, Canvas tokens are encrypted, and
        sign-in attempts are rate-limited. You can sign out every other device from the round button at the top, and
        changing your password does that automatically.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li><b>Download your data:</b> the round button at the top → Your account → Download my data.</li>
        <li><b>Disconnect your calendar:</b> Calendar → ⋯ → Google &amp; Apple Calendar → Disconnect. This deletes the saved address.</li>
        <li><b>Disconnect Canvas:</b> Connect Canvas → Disconnect. This deletes the saved token and turns off alerts.</li>
        <li><b>Delete your account:</b> the round button at the top → Your account → Delete account. This permanently removes your account, courses, Canvas connection and alerts.</li>
      </ul>

      <h2>Age</h2>
      <p>GradePace is for people 13 and older. Please don&apos;t create an account if you&apos;re under 13.</p>

      <h2>Changes</h2>
      <p>If this policy changes, the date at the top will change too.</p>
    </LegalPage>
  );
}

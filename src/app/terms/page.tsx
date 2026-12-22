import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms · GradePace" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use" updated="December 8, 2026">
      <p>By creating an account or using GradePace, you agree to these terms.</p>

      <h2>What GradePace is</h2>
      <p>
        GradePace is a free study-planning tool. Its grade calculations, projections and study-hour
        suggestions are estimates based on the information you enter or import. They aren&apos;t official
        grades. Your teacher, school and Canvas are always the final word, so check anything important
        with them.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 13 or older.</li>
        <li>Keep your password and recovery code private. You&apos;re responsible for what happens in your account.</li>
        <li>Only connect your own Canvas account, and follow your school&apos;s rules about using it.</li>
      </ul>

      <h2>Fair use</h2>
      <p>
        Don&apos;t try to break, overload or get around the app&apos;s security, access other people&apos;s
        data, or use it for anything illegal. Accounts that do may be removed.
      </p>

      <h2>No guarantees</h2>
      <p>
        GradePace is provided &ldquo;as is&rdquo;. It may change, have mistakes, or be unavailable at times,
        and notifications may be delayed or missed. Keep your own record of anything you can&apos;t afford
        to lose; you can download your data at any time.
      </p>

      <h2>Ending</h2>
      <p>
        You can delete your account whenever you like from the round button at the top. If GradePace shuts down,
        you&apos;ll be able to download your data first wherever possible.
      </p>
    </LegalPage>
  );
}

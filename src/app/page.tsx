import { AppGate } from "@/components/AppGate";
import { AccountProvider } from "@/lib/account";

export default function Home() {
  return (
    <AccountProvider>
      <AppGate />
    </AccountProvider>
  );
}

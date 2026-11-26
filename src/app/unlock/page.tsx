import type { Metadata } from "next";
import { UnlockForm } from "@/components/unlock/UnlockForm";

export const metadata: Metadata = { title: "암호 문구 입력 · 루틴 보드" };

export default function UnlockPage() {
  return <UnlockForm />;
}

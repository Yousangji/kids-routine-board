"use client";

import { useState, type FormEvent } from "react";
import { Seal } from "@/components/board/Seal";
import "./unlock.css";

type Status = "idle" | "sending" | "wrong" | "unreachable";

const MESSAGES: Readonly<Record<Status, string | null>> = {
  idle: null,
  sending: null,
  wrong: "암호 문구가 맞지 않아요.",
  unreachable: "서버에 연결하지 못했어요. 인터넷을 확인해 주세요.",
};

export function UnlockForm() {
  const [passphrase, setPassphrase] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase }),
      });
      if (response.ok) {
        window.location.replace("/");
        return;
      }
      setStatus(response.status === 401 ? "wrong" : "unreachable");
    } catch {
      setStatus("unreachable");
    }
  }

  const message = MESSAGES[status];
  return (
    <main className="unlock">
      <div className="unlock__sheet">
        <Seal className="unlock__seal" />
        <form className="unlock__form" onSubmit={submit}>
          <p className="unlock__kicker">부모님 확인</p>
          <h1 className="unlock__title">처음 한 번만 암호 문구를 입력해요</h1>
          <p className="unlock__hint">부모님 확인용이에요. 이 기기에는 400일 동안 기억돼요.</p>
          <label className="unlock__label" htmlFor="passphrase">
            암호 문구
          </label>
          <input
            id="passphrase"
            className="unlock__input"
            type="password"
            name="passphrase"
            autoComplete="current-password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            placeholder="부모님만 아는 문구"
            required
          />
          {message ? (
            <p className="unlock__error" role="alert">
              {message}
            </p>
          ) : null}
          <button className="unlock__submit" type="submit" disabled={status === "sending" || passphrase.length === 0}>
            확인
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="unlock__back" href="/">
            보드로 돌아가기
          </a>
        </form>
      </div>
    </main>
  );
}

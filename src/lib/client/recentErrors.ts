/**
 * The parent menu's "최근 오류" list: times on the Seoul clock and causes in plain Korean, never raw codes.
 * The messages come from the press saver and the send queue (see usePressSaver and eventQueue).
 */

export type ErrorEntry = { readonly at: string; readonly message: string };
export type PanelProblem = { readonly source: "calendar" | "weather"; readonly code: string };
export type ErrorLine = { readonly time: string | null; readonly text: string };

const MAX_LINES = 4;

const seoulClock = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Seoul",
});

/** "07:30" on the Seoul clock for an ISO instant; "--:--" when it cannot be read. */
export function formatErrorTime(at: string): string {
  const instant = new Date(at);
  if (Number.isNaN(instant.getTime())) return "--:--";
  const parts = seoulClock.formatToParts(instant);
  const part = (type: "hour" | "minute") => parts.find((entry) => entry.type === type)?.value ?? "--";
  return `${part("hour")}:${part("minute")}`;
}

const isQuota = (cause: string) => /quota/i.test(cause);

const WRITE_FAILURES: readonly { readonly prefix: string; readonly what: string }[] = [
  { prefix: "기기에 저장하지 못함", what: "기기에 저장하지 못함" },
  { prefix: "보낼 줄에 저장하지 못함", what: "보낼 기록을 저장하지 못함" },
];

const PATTERNS: readonly { readonly test: RegExp; readonly say: (match: RegExpMatchArray) => string }[] = [
  { test: /^no connection$/, say: () => "인터넷에 연결되지 않아 기록을 보내지 못했어요" },
  { test: /^server answered \d+$/, say: () => "서버가 답하지 않아 기록을 보내지 못했어요" },
  { test: /^\w+: (\d+) (?:press\(es\)|item\(s\)) set aside$/, say: (match) => `서버가 받지 않은 기록 ${match[1]}개를 따로 뒀어요` },
  { test: /server refused the batch/, say: () => "서버가 기록을 받지 않았어요" },
  { test: /^could not read the device store/, say: () => "기기에 둔 보낼 기록을 읽지 못했어요" },
  { test: /^기기에서 오늘 기록을 읽지 못함/, say: () => "기기에서 오늘 기록을 읽지 못했어요" },
];

function describeOne(message: string): string {
  const write = WRITE_FAILURES.find(({ prefix }) => message.startsWith(prefix));
  if (write) return `${write.what} · ${isQuota(message) ? "저장 공간이 부족해요" : "다시 해 볼게요"}`;
  for (const { test, say } of PATTERNS) {
    const match = message.match(test);
    if (match) return say(match);
  }
  return "알 수 없는 문제가 있었어요";
}

/** One stored message (possibly two failures joined by " / ") as plain sentences. */
export function describeError(message: string): string {
  return message.split(" / ").map(describeOne).join(", ");
}

const PANEL_SOURCE: Readonly<Record<PanelProblem["source"], string>> = {
  calendar: "일정을 가져오지 못했어요",
  weather: "날씨를 가져오지 못했어요",
};

export function describePanelFailure(source: PanelProblem["source"], code: string): string {
  const cause = code === "timeout" || code === "network" ? "인터넷이 느리거나 끊겼어요" : "서버가 답하지 않았어요";
  return `${PANEL_SOURCE[source]} · ${cause}`;
}

/** The newest few timed errors first, one line per failure (a press can fail twice), then what the side panel could not fetch right now. */
export function recentErrorLines(entries: readonly ErrorEntry[], problems: readonly PanelProblem[]): readonly ErrorLine[] {
  const timed = [...entries]
    .sort((a, b) => b.at.localeCompare(a.at))
    .flatMap((entry) =>
      entry.message.split(" / ").map((message) => ({ time: formatErrorTime(entry.at), text: describeOne(message) })),
    )
    .slice(0, MAX_LINES);
  const untimed = problems.map((problem) => ({ time: null, text: describePanelFailure(problem.source, problem.code) }));
  return [...timed, ...untimed];
}

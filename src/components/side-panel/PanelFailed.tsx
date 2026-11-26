import type { ReactNode } from "react";
import "./side-panel.css";

type Props = {
  readonly what: string;
  readonly onRetry: () => void;
  readonly extra?: ReactNode;
};

/** The "could not fetch" look. It must never be mistaken for the calm "nothing today" look. */
export function PanelFailed({ what, onRetry, extra }: Props) {
  return (
    <div className="panel-failed" role="alert" data-testid="panel-failed">
      <p className="panel-failed__message">
        <span className="panel-failed__mark" aria-hidden="true">
          !
        </span>
        <span>{what}을(를) 가져오지 못했어요</span>
      </p>
      {extra}
      <button type="button" className="panel-failed__retry" onClick={onRetry}>
        다시 시도
      </button>
    </div>
  );
}

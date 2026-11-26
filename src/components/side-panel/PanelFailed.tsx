import "./side-panel.css";

type Props = {
  /** The whole sentence, written out for each panel (e.g. "날씨를 가져오지 못했어요"). */
  readonly message: string;
  /** A small picture of what is missing. */
  readonly picture: string;
  readonly onRetry: () => void;
};

/**
 * The "could not fetch" look: a dashed line in dark seal ink round a small picture and one sentence, and a
 * retry set like a footnote link. It must never be mistaken for the calm "nothing today" line.
 */
export function PanelFailed({ message, picture, onRetry }: Props) {
  return (
    <div className="panel-failed" role="alert" data-testid="panel-failed">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="panel-failed__picture" src={picture} alt="" width={44} height={44} draggable={false} />
      <p className="panel-failed__message">{message}</p>
      <button type="button" className="panel-failed__retry" onClick={onRetry}>
        다시 시도<span aria-hidden="true"> →</span>
      </button>
    </div>
  );
}

type LoadingProps = {
  /** Read out by screen readers, e.g. "날씨 불러오는 중". */
  readonly label: string;
  readonly picture: string;
};

/** Loading, in print: a hairline, the small picture breathing, and "불러오는 중…". */
export function PanelLoading({ label, picture }: LoadingProps) {
  return (
    <div className="panel-loading" role="status" aria-label={label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="panel-loading__picture" src={picture} alt="" width={36} height={36} draggable={false} />
      <span className="panel-loading__words">불러오는 중…</span>
    </div>
  );
}

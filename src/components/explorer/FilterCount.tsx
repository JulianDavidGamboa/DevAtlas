import { getConceptNoun } from '../../lib/filters';

interface Props {
  count: number;
  className: string | undefined;
}

/** Counter of a filter button; the noun is read by screen readers only. */
export default function FilterCount({ count, className }: Props) {
  return (
    <>
      <span className={className} data-count>
        {count}
      </span>
      <span className="visually-hidden">{` ${getConceptNoun(count)}`}</span>
    </>
  );
}

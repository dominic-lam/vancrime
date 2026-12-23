import type { Dataset } from '../data/dataset';
import { formatCount, formatDate } from '../data/words';

export function AboutData({ dataset }: { dataset: Dataset }) {
  const [main, ...separate] = dataset.sources;
  return (
    <footer id="about">
      <h2>About the data</h2>
      <div className="notes">
        <section>
          <h3>Where it comes from</h3>
          <p>
            Source: <a href="https://geodash.vpd.ca/opendata/">Vancouver Police Department open data</a>,
            last updated {formatDate(main.last_modified)} and fetched here every week. This page is free
            and non-commercial, and is not run or endorsed by the police.
          </p>
        </section>
        {separate.map((source) => (
          <section key={source.file}>
            <h3>{source.years.join(', ')} comes from a separate file</h3>
            <p>
              The police file for all years has no {source.years.join(', ')}. Those{' '}
              {formatCount(source.rows)} records come from the police’s own file for that year, last
              updated {formatDate(source.last_modified)}, so later corrections may be missing. The
              trend marks the year with an asterisk.
            </p>
          </section>
        ))}
        <section>
          <h3>What the police leave out</h3>
          <p>
            Offences against a person and homicides have no street and no time, to protect privacy. The
            table says “Withheld”. All other places are given only to the hundred block and are
            approximate, so none points to a person or a property.
          </p>
        </section>
        <section>
          <h3>What a count means</h3>
          <p>
            One record is one offence the police found had happened. It is not every call or complaint,
            it can be reclassified later, and it can’t be compared with Statistics Canada figures. Don’t
            use it to judge how safe a place is.
          </p>
        </section>
      </div>
    </footer>
  );
}

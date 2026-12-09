import { pageMeta } from '../../_lib/meta';

// The goal detail title lives here: a layout above [id] only sees the static locale param, so the title prerenders
// (generateMetadata on the [id] page awaits the per-request id and blocks the production build).
// The goals list page sets its own title, which overrides this one.
export const generateMetadata = pageMeta('goal');

export default function GoalsLayout({ children }: LayoutProps<'/[locale]/goals'>) {
  return children;
}

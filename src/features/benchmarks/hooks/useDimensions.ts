import { useSession } from '@/features/session';
import { DIMENSIONS, type Dimension } from '../lib/benchmarks';

/** The Rankings tabs for this seat. A client only ever sees its own company, so
 *  "by client" would be a single row. */
export function useDimensions(): Dimension[] {
  const { seatCategory } = useSession();
  return seatCategory === 'client' ? DIMENSIONS.filter((d) => d !== 'client') : DIMENSIONS;
}

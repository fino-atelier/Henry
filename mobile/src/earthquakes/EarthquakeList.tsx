import { View } from 'react-native';

import { AlertCard } from '../AlertCard';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import {
  describeEarthquake,
  earthquakeNote,
  formatMagnitude,
  pickEarthquakes,
  type Earthquakes,
} from './earthquakes';

type Props = {
  data: Earthquakes | undefined;
  failed: boolean;
  now: Date;
  minMagnitude: number;
};

// 하루 동안의 국내 지진과 발효 중인 지진해일 특보. 없으면 아무것도 보이지 않는다.
export function EarthquakeList({ data, failed, now, minMagnitude }: Props) {
  const styles = useStyles();
  const tsunamis = data?.tsunamis ?? [];
  const earthquakes = pickEarthquakes(data?.earthquakes ?? [], minMagnitude);
  const note = earthquakeNote(data, failed, now);
  const empty = tsunamis.length === 0 && earthquakes.length === 0;
  if (empty && !note) return null;

  return (
    <View style={styles.list}>
      {tsunamis.map(({ level, label, areas, issuedAt, remarks }) => (
        <AlertCard
          key={`${label} ${issuedAt} ${areas}`}
          tone={level >= 2 ? 'warning' : 'advisory'}
          title={label}
          detail={[areas.join(', '), remarks].filter(Boolean).join('\n')}
        />
      ))}
      {earthquakes.map((earthquake) => (
        <AlertCard
          key={`${earthquake.occurredAt} ${earthquake.place}`}
          tone="advisory"
          title={formatMagnitude(earthquake.magnitude)}
          detail={describeEarthquake(earthquake, now)}
        />
      ))}
      <Text style={styles.note}>
        {[note, !empty && `${data?.source} · 긴급재난문자를 대신하지 않아요. 재난문자를 켜 두세요.`]
          .filter(Boolean)
          .join('\n')}
      </Text>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  list: { gap: 8 },
  note: { marginBottom: 12, ...type.footnote, lineHeight: 18, color: colors.textTertiary },
}));

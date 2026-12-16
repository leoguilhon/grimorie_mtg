import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardSearch } from '@/components/card-search';

export default function CardsTab() {
  return <CardSearch topInset={useSafeAreaInsets().top} />;
}

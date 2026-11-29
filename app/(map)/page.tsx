import { Suspense } from 'react';
import { MapView } from '@/components/map/MapView';

export default function MapPage() {
  return (
    <Suspense fallback={<div className="m-5 h-[calc(100%-2.5rem)] rounded-figure bg-well" />}>
      <MapView />
    </Suspense>
  );
}

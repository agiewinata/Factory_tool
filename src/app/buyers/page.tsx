'use client';

// All buyers, the ones who still have to pay first.
import { PeopleList } from '@/components/shared/People';

export default function BuyersPage() {
  return <PeopleList side="sell" />;
}

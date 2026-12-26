'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { CreateDelegationInput } from '@delegolabs/types';
import { Button } from '@delegolabs/ui';
import { KillSwitchModal } from '../../components/KillSwitchModal';
import {
  DelegationList,
  DelegationWizard,
} from '../../components/delegations/public';
import { useDelegations } from '../../hooks/useDelegations';

export default function DelegationsPage() {
  const t = useTranslations('delegations');
  const {
    delegations,
    loading,
    error,
    pendingIds,
    createDelegation,
    updateDelegation,
    revokeDelegation,
  } = useDelegations();
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  const activeDelegationCount = delegations.filter(
    (delegation) => delegation.status === 'active'
  ).length;

  async function handleConfirmRevokeAll() {
    const activeDelegations = delegations.filter(
      (delegation) => delegation.status === 'active'
    );
    await Promise.all(
      activeDelegations.map((delegation) => revokeDelegation(delegation.id))
    );
  }

  async function handleCreateDelegation(input: CreateDelegationInput) {
    const created = await createDelegation(input);
    if (!created) {
      throw new Error('Failed to create delegation');
    }
    setIsWizardOpen(false);
  }

  return (
    <div className="settings-page">
      <header className="header">
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h1>{t('pageTitle')}</h1>
            <p>
              {t('pageDescription')}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => setIsWizardOpen((open) => !open)}
            aria-expanded={isWizardOpen}
          >
            {isWizardOpen ? t('closeWizard') : t('newDelegation')}
          </Button>
        </div>
      </header>

      <KillSwitchModal
        activeDelegationCount={activeDelegationCount}
        onConfirmRevokeAll={handleConfirmRevokeAll}
      />

      {error && (
        <div className="settings-status error" role="alert">
          {error}
        </div>
      )}

      {isWizardOpen && (
        <DelegationWizard
          onSubmit={handleCreateDelegation}
          onCancel={() => setIsWizardOpen(false)}
        />
      )}

      <DelegationList
        delegations={delegations}
        loading={loading}
        pendingIds={pendingIds}
        onUpdate={updateDelegation}
        onRevoke={revokeDelegation}
      />
    </div>
  );
}

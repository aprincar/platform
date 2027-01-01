import { Button, Table, Text } from '@mantine/core';
import { ArrowLeft, CloudDownload, RefreshCw, Trash2 } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useState, useEffect, useRef } from 'react';
import { db } from '@aprincar/storage';
import { useAppStore } from '../app-store';
import { hasDownloadIntent, removeOfflineDownload } from '../offline-download';
import type { RegistryEntry } from '@aprincar/extension-contracts';
import { OfflineStorageQuotaError } from '@aprincar/extension-manager';
import { TrustBadge, OfflineBadge } from '@aprincar/ui';

export function ParentOffline() {
  const navigate = useNavigate();
  const { registry, isOfflineReady, prepareOffline } = useAppStore();

  const statusSequence = useRef(0);
  const [error, setError] = useState('');
  const [offlineMap, setOfflineMap] = useState<Record<string, boolean>>({});
  const [intentMap, setIntentMap] = useState<Record<string, boolean>>({});
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [storageStats, setStorageStats] = useState({
    profileCount: 0,
    sessionCount: 0,
    evidenceCount: 0,
    offlineGameCount: 0,
    bundleBytes: 0,
  });

  const refreshStatus = async () => {
    const sequence = ++statusSequence.current;
    try {
      const map: Record<string, boolean> = {};
      const intents: Record<string, boolean> = {};
      for (const entry of registry) {
        map[entry.id] = await isOfflineReady(entry);
        intents[entry.id] = await hasDownloadIntent(entry);
      }
      const [profiles, sessions, evidence, cached] = await Promise.all([
        db.profiles.count(),
        db.sessions.count(),
        db.evidence.count(),
        db.extensionCache.toArray(),
      ]);
      const encoder = new TextEncoder();
      const bundleBytes = cached.reduce(
        (sum, row) =>
          sum + encoder.encode(row.html).byteLength + encoder.encode(JSON.stringify(row.manifest)).byteLength,
        0,
      );
      if (sequence !== statusSequence.current) return;
      setOfflineMap(map);
      setIntentMap(intents);
      setStorageStats({
        profileCount: profiles,
        sessionCount: sessions,
        evidenceCount: evidence,
        offlineGameCount: Object.values(map).filter(Boolean).length,
        bundleBytes,
      });
      setError('');
    } catch {
      if (sequence === statusSequence.current) setError('Não foi possível consultar os downloads.');
    }
  };

  useEffect(() => {
    void refreshStatus();
    return () => {
      statusSequence.current++;
    };
  }, [registry, isOfflineReady]);

  const changeDownload = async (entry: RegistryEntry, remove: boolean) => {
    setLoadingMap((prev) => ({ ...prev, [entry.id]: true }));
    setError('');
    try {
      if (remove) await removeOfflineDownload(entry);
      else await prepareOffline(entry);
      await refreshStatus();
    } catch (cause) {
      setError(
        cause instanceof OfflineStorageQuotaError
          ? cause.message
          : remove
            ? 'Não foi possível remover o download.'
            : 'Não foi possível baixar o jogo. Confira a conexão e o espaço disponível.',
      );
    } finally {
      setLoadingMap((prev) => ({ ...prev, [entry.id]: false }));
    }
  };

  return (
    <div className="aprincar-page approved-parent-page offline-manager-page">
      <section className="section-head approved-parent-header">
        <div>
          <Button
            variant="subtle"
            color="gray"
            leftSection={<ArrowLeft size={16} />}
            onClick={() => navigate({ to: '/parent' })}
            mb="xs"
          >
            Voltar para Painel do Responsável
          </Button>
          <div className="approved-kicker">Armazenamento & Funcionamento Local</div>
          <h1 style={{ fontSize: 34 }}>Gerenciador Offline</h1>
          <p>
            Controle quais jogos ficam baixados neste dispositivo para brincar sem conexão com a internet.
          </p>
        </div>
      </section>

      {/* KPI stats */}
      <div className="parent-kpis">
        <div className="parent-card approved-parent-card">
          <Text size="sm" c="dimmed">
            Jogos baixados
          </Text>
          <Text fz={32} fw={900}>
            {storageStats.offlineGameCount} de {registry.length}
          </Text>
          <Text size="xs" c="var(--ap-green-text)">
            Prontos para uso offline
          </Text>
        </div>

        <div className="parent-card approved-parent-card">
          <Text size="sm" c="dimmed">
            Tamanho dos jogos baixados
          </Text>
          <Text fz={32} fw={900}>
            {(storageStats.bundleBytes / (1024 * 1024)).toFixed(1)} MB
          </Text>
          <Text size="xs" c="dimmed">
            HTML e manifestos; não inclui outros dados do navegador
          </Text>
        </div>

        <div className="parent-card approved-parent-card">
          <Text size="sm" c="dimmed">
            Evidências & Registros
          </Text>
          <Text fz={32} fw={900}>
            {storageStats.evidenceCount}
          </Text>
          <Text size="xs" c="dimmed">
            em {storageStats.sessionCount} sessões locais
          </Text>
        </div>
      </div>

      {/* Games management table */}
      <div className="parent-card approved-parent-card">
        <div className="section-head offline-manager-heading" style={{ marginBottom: 16 }}>
          <div>
            <h3>Gerenciamento de Jogos</h3>
            <p>Baixe para jogar em viagens ou em locais sem internet.</p>
          </div>
          <Button variant="light" color="blue" leftSection={<RefreshCw size={14} />} onClick={refreshStatus}>
            Atualizar status
          </Button>
        </div>

        {error && (
          <Text role="alert" c="var(--ap-error)">
            {error}
          </Text>
        )}
        <div className="offline-manager-table-wrap">
          <Table className="offline-manager-table" verticalSpacing="md" role="table">
            <Table.Thead role="rowgroup">
              <Table.Tr role="row">
                <Table.Th role="columnheader">Jogo</Table.Th>
                <Table.Th role="columnheader">Confiança</Table.Th>
                <Table.Th role="columnheader">Status Offline</Table.Th>
                <Table.Th role="columnheader" style={{ textAlign: 'right' }}>
                  Ação
                </Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody role="rowgroup">
              {registry.map((entry) => {
                const isReady = Boolean(offlineMap[entry.id]);
                const isLoading = Boolean(loadingMap[entry.id]);
                const title = entry.name?.['pt-BR'] ?? entry.id;

                return (
                  <Table.Tr key={entry.id} role="row">
                    <Table.Td role="cell">
                      <strong>{title}</strong>
                      <Text size="xs" c="dimmed">
                        {entry.id} · v{entry.version}
                      </Text>
                    </Table.Td>
                    <Table.Td role="cell">
                      <TrustBadge trust={entry.trust} />
                    </Table.Td>
                    <Table.Td role="cell">
                      <OfflineBadge ready={isReady} />
                    </Table.Td>
                    <Table.Td role="cell" className="offline-manager-actions" style={{ textAlign: 'right' }}>
                      {isReady || intentMap[entry.id] ? (
                        <Button
                          variant="subtle"
                          color="red"
                          size="xs"
                          leftSection={<Trash2 size={13} />}
                          loading={isLoading}
                          onClick={() => changeDownload(entry, true)}
                        >
                          Remover download
                        </Button>
                      ) : null}
                      {!isReady && (
                        <Button
                          className="ap-primary"
                          size="xs"
                          leftSection={<CloudDownload size={13} />}
                          loading={isLoading}
                          onClick={() => changeDownload(entry, false)}
                        >
                          Baixar offline
                        </Button>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </div>
      </div>
    </div>
  );
}

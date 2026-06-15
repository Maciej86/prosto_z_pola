import { Button, Card, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { Search } from 'lucide-react';
import { ListLoader } from '../shared/ListStates';
import { FieldMapPicker } from './FieldMapPicker';
import { useLocation } from './useLocation';
import { parsePolishAddress } from './formatAddress';
import { useTk } from '../../../core/i18n/useTk';
import { useRole } from '../../../core/auth/useRole';

/** Lokalizacja pola rolnika (`/konto/lokalizacja`): zapisana lokalizacja + edytor (mapa z pinezką). */
export const LocationPage = () => {
  const { t, tk } = useTk();
  const { isFarmer } = useRole();
  const loc = useLocation();

  return (
    <Stack gap="lg" maw={680}>
      <div>
        <Title order={2} c="forest.9">{t('account.location.title')}</Title>
        <Text c="dimmed" mt={4}>{t('account.location.lead')}</Text>
      </div>

      {loc.loading ? (
        <ListLoader />
      ) : (
        <>
          {loc.saved && (
            <Card withBorder radius="lg" padding="lg">
              <Title order={3} c="forest.9" mb="md">
                {t('account.location.savedTitle')}
              </Title>
              <Stack gap={4}>
                {loc.saved.address && (
                  <Stack gap={2}>
                    {parsePolishAddress(loc.saved.address).map((p, i) => (
                      <Text key={`${p.key}-${i}`} fz="sm">
                        {p.key !== 'other' && (
                          <Text span fw={600} c="forest.9">
                            {tk(`account.location.addressParts.${p.key}`)}:{' '}
                          </Text>
                        )}
                        {p.value}
                      </Text>
                    ))}
                  </Stack>
                )}
                <Text fz="xs" c="dimmed">
                  {t('account.location.coords', { lat: loc.saved.lat!.toFixed(5), lng: loc.saved.lng!.toFixed(5) })}
                </Text>
                {/* „Dojazd" dotyczy odbioru z pola — pokazujemy tylko rolnikowi. */}
                {isFarmer && (
                  <>
                    <TextInput
                      mt="xs"
                      label={t('account.location.directions')}
                      placeholder={t('account.location.directionsPlaceholder')}
                      value={loc.directions}
                      onChange={(e) => loc.setDirections(e.currentTarget.value)}
                    />
                    <Button
                      color="forest.8"
                      radius="xl"
                      loading={loc.savingDirections}
                      onClick={() => void loc.saveDirections()}
                      style={{ alignSelf: 'flex-start' }}
                    >
                      {t('account.location.saveDirections')}
                    </Button>
                  </>
                )}
              </Stack>
            </Card>
          )}

          <Card withBorder radius="lg" padding="lg">
            <Title order={3} c="forest.9" mb="md">
              {loc.saved ? t('account.location.changeTitle') : t('account.location.pickTitle')}
            </Title>
            <Stack gap="md">
              <Group align="flex-end" gap="sm">
                <TextInput
                  style={{ flex: 1 }}
                  label={t('account.location.search')}
                  placeholder={t('account.location.searchPlaceholder')}
                  value={loc.query}
                  onChange={(e) => loc.setQuery(e.currentTarget.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void loc.search(); } }}
                />
                <Button leftSection={<Search size={16} />} loading={loc.searching} onClick={() => void loc.search()}>
                  {t('account.location.searchBtn')}
                </Button>
              </Group>

              {loc.results.length > 0 && (
                <Stack gap={4}>
                  {loc.results.map((r) => (
                    <Button key={`${r.lat},${r.lng}`} color="forest" variant="subtle" justify="flex-start" onClick={() => loc.pickResult(r)}>
                      <Text fz="sm" truncate>{r.label}</Text>
                    </Button>
                  ))}
                </Stack>
              )}

              <FieldMapPicker value={loc.pin} onChange={loc.setPinAt} recenterTo={loc.recenterTo} />
              <Text fz="xs" c="dimmed">
                {loc.pin ? t('account.location.coords', { lat: loc.pin.lat.toFixed(5), lng: loc.pin.lng.toFixed(5) }) : t('account.location.noPin')}
              </Text>

              <Button color="forest.8" radius="xl" loading={loc.saving} onClick={() => void loc.save()} style={{ alignSelf: 'flex-start' }}>
                {t('account.location.save')}
              </Button>
            </Stack>
          </Card>
        </>
      )}
    </Stack>
  );
};

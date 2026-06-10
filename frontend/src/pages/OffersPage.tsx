import { Alert, Card, Group, Loader, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useOffers } from '../hooks/useOffers';

// Widok listy ofert — tylko prezentacja. Logika siedzi w useOffers().
export const OffersPage = () => {
  const { offers, loading, error } = useOffers();

  return (
    <Stack gap="lg">
      <div>
        <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
          Świeże zbiory w okolicy
        </Text>
        <Title order={1} ff="'Fraunces', serif">
          Co dziś dojrzało blisko Ciebie?
        </Title>
      </div>

      {loading && (
        <Group gap="xs">
          <Loader size="sm" color="forest" />
          <Text c="dimmed">Ładowanie ofert…</Text>
        </Group>
      )}

      {error && !loading && (
        <Alert color="honey" title="Backend jeszcze nie udostępnia ofert">
          {error}. Endpoint <code>GET /api/offers</code> dodamy w kolejnym kroku — wtedy ta lista
          zacznie się wypełniać prawdziwymi danymi z bazy.
        </Alert>
      )}

      {!loading && !error && offers.length === 0 && (
        <Text c="dimmed">Brak ofert do wyświetlenia.</Text>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="lg">
        {offers.map((offer) => (
          <Card key={offer.id} withBorder radius="lg" padding="md" bg="#FBF8F0">
            <Title order={3} fz="lg" ff="'Fraunces', serif">
              {offer.title}
            </Title>
            <Text c="dimmed" fz="sm">
              {offer.address}
            </Text>
            <Text fw={700} c="forest.9" mt="sm">
              {offer.priceCrate} zł / {offer.unit}
            </Text>
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  );
};

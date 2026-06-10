import { useParams } from 'react-router-dom';
import { Badge, Stack, Text, Title } from '@mantine/core';

// Widok pojedynczej oferty (szczegóły). Logikę pobierania dołożymy w useOffer(id).
export const OfferPage = () => {
  const { id } = useParams();

  return (
    <Stack gap="sm">
      <Badge color="forest" variant="light">
        Oferta #{id}
      </Badge>
      <Title order={1} ff="'Fraunces', serif">
        Szczegóły oferty
      </Title>
      <Text c="dimmed">
        Tu trafi pełny widok oferty (galeria, cennik, sposób odbioru, mapa pola, karta rolnika) —
        przeniesiemy go z szablonu <code>theme/oferta.html</code> na komponenty Mantine.
      </Text>
    </Stack>
  );
};

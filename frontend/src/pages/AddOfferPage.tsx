import {
  Button,
  Group,
  NumberInput,
  Select,
  Stack,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';

// Panel dodawania oferty (rolnik). Logikę formularza/walidacji wyniesiemy do useOfferForm.
export const AddOfferPage = () => {
  return (
    <Stack gap="md" maw={640}>
      <Title order={1} ff="'Fraunces', serif">
        Wystaw towar prosto z pola
      </Title>

      <TextInput label="Nazwa produktu" placeholder="np. Jabłka Szampion" />

      <Select
        label="Kategoria"
        placeholder="Wybierz kategorię"
        data={['Owoce', 'Warzywa', 'Ziemniaki i okopowe', 'Zboża', 'Jaja i nabiał', 'Miód i przetwory']}
      />

      <Textarea label="Opis" placeholder="Odmiana, kiedy zbierane, czy pryskane…" minRows={3} autosize />

      <Group grow>
        <NumberInput label="Cena (w skrzynkach)" placeholder="2,40" suffix=" zł" decimalScale={2} />
        <NumberInput label="Cena (zbiór z pola)" placeholder="1,60" suffix=" zł" decimalScale={2} />
      </Group>

      <TextInput label="Adres / lokalizacja pola" placeholder="Sadowa 14, 27‑600 Sandomierz" />

      <Group justify="flex-end" mt="sm">
        <Button variant="default" radius="xl">
          Zapisz szkic
        </Button>
        <Button radius="xl">Opublikuj ofertę →</Button>
      </Group>
    </Stack>
  );
};

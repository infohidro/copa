// Dados fixos da Copa Grand Park: elencos, goleiros e tabela de jogos.

const team = (id, color, names, captain) => ({
  id,
  name: id.charAt(0).toUpperCase() + id.slice(1),
  color,
  players: names.map((name) => ({
    id: `${id}-${slug(name)}`,
    name,
    ...(name === captain ? { captain: true } : {}),
  })),
});

function slug(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export const TEAMS = [
  team('vermelho', '#d32f2f',
    ['Vinícius Tricolor', 'Matheus', 'Conrado', 'Marcao', 'Nori', 'Cláudio', 'Ramos', 'Julmar'],
    'Julmar'),
  team('azul', '#1976d2',
    ['Lucas Morador', 'Rangel', 'Fabiano', 'Rafael Praça', 'Leandro Winckler', 'Meno Bom', 'Gustavo', 'Rodrigo'],
    'Rodrigo'),
  team('verde', '#2e7d32',
    ['Leandro Praça', 'Matheus Quadra A', 'Caio', 'Fabiano A1', 'Marcelo Pai do Pedro', 'Ricardo', 'Mamute', 'Jean'],
    'Jean'),
  team('branco', '#f5f5f5',
    ['Valmir', 'Miquéias Duarte', 'Leandro', 'Lucas', 'Valdez', 'Helton', 'Leo', 'Rafael Tiquinho'],
    'Rafael Tiquinho'),
];

export const GOALKEEPERS = [
  { id: 'gk-angelo', name: 'Ângelo' },
  { id: 'gk-robson', name: 'Robson' },
  { id: 'gk-mario', name: 'Mário' },
  { id: 'gk-heitor', name: 'Heitor' },
];

const fixture = (n, home, away, gkHome, gkAway) => ({
  id: `j${n}`,
  label: `${n}º Jogo`,
  home,
  away,
  gk: { home: gkHome, away: gkAway },
});

export const FIXTURES = [
  fixture(1, 'verde', 'branco', 'gk-mario', 'gk-heitor'),
  fixture(2, 'azul', 'vermelho', 'gk-angelo', 'gk-robson'),
  fixture(3, 'azul', 'verde', 'gk-heitor', 'gk-robson'),
  fixture(4, 'vermelho', 'branco', 'gk-angelo', 'gk-mario'),
  fixture(5, 'vermelho', 'verde', 'gk-heitor', 'gk-angelo'),
  fixture(6, 'azul', 'branco', 'gk-mario', 'gk-robson'),
];

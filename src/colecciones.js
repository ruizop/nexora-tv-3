// Selección editorial pública. Solo se presenta después de desbloquear el área.
// Los proveedores gestionan sus propias condiciones de acceso y reproducción.
const reading = (slug, title, author, reader) => ({
  title,
  detail: reader + ' lee a ' + author,
  url: 'https://www.hystericalliterature.com/' + slug,
})

export const collections = [
  {
    name: 'Intimidad y encuentros',
    intro:
      'Dos historias de Rebecca Stewart sobre la relación con el propio cuerpo y el encuentro con otra persona.',
    films: [
      {
        title: 'Wash Me',
        detail:
          '20 min · La directora parte de su experiencia con el cáncer de mama para contar cómo se recupera la confianza en el propio cuerpo.',
        url: 'https://erikalust.com/film/wash-me',
      },
      {
        title: 'When Harri Met Sally',
        detail:
          '18 min · Un viaje a Los Ángeles y un encuentro en patines ponen a prueba las expectativas románticas de Sally.',
        url: 'https://erikalust.com/film/harri-sally',
      },
    ],
  },
  {
    name: 'Fantasía y memoria',
    intro: 'Erika Lust explora el deseo a través de una leyenda marina y una fiesta de época.',
    films: [
      {
        title: 'Siren Song',
        detail:
          '16 min · Un hombre escucha una voz en la playa y empieza a dudar de lo que creía saber sobre las sirenas.',
        url: 'https://erikalust.com/film/siren-song',
      },
      {
        title: 'Dirty Martini Sex Party',
        detail:
          '22 min · Una fiesta de los años sesenta sirve de escenario para explorar la libertad sexual de la época.',
        url: 'https://xconfessions.com/film/dirty-martini-sex-party',
      },
    ],
  },
  {
    name: 'Cine independiente en línea',
    catalogs: true,
    intro:
      'Dos catálogos que actualizan sus propios editores. Abre la sección gratuita y revisa los requisitos de cada título.',
    films: [
      {
        title: 'ERIKALUST',
        detail: 'Selección del estudio con películas y cortos de autor.',
        url: 'https://erikalust.com/categories/watch-free-porn',
      },
      {
        title: 'XConfessions',
        detail: 'Cortometrajes inspirados en historias enviadas por la comunidad.',
        url: 'https://xconfessions.com/categories/watch-free',
      },
    ],
  },
  {
    name: 'Literatura en primer plano',
    intro:
      'Ocho sesiones de Hysterical Literature. En esta serie de videoarte de Clayton Cubitt, cada participante elige un libro y lo lee ante la cámara.',
    films: [
      reading('alicia', 'Leaves of Grass', 'Walt Whitman', 'Alicia'),
      reading('danielle', 'Still Life with Woodpecker', 'Tom Robbins', 'Danielle'),
      reading('teresa', 'Sexing the Cherry', 'Jeanette Winterson', 'Teresa'),
      reading('sole', 'Beloved', 'Toni Morrison', 'Solé'),
      reading('marne', 'Self-Portrait in a Convex Mirror', 'John Ashbery', 'Marne'),
      reading('janet', 'Friendship and Character', 'Ralph Waldo Emerson', 'Janet'),
      reading('toni', 'The Portrait of a Lady', 'Henry James', 'Toni'),
      reading('fette', 'The Loser', 'Thomas Bernhard en francés', 'Fette'),
    ],
  },
]

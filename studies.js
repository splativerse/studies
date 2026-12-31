// One catalogue for the landing page and the navigation in each standalone build.
;(() => {
  const studies = [
    {
      id: 'plantae', title: 'Plantae', field: 'Vegetation',
      description: 'Grow a specimen or a stand. Vary light, moisture and seasonal stress.',
      paper: 'light-dark(#dce6d3, #2c483c)', ink: 'light-dark(#305840, #c2e5c3)',
    },
    {
      id: 'botanist', title: 'Botanist', field: 'Plant communities',
      description: 'Follow a climate gradient and see where neighboring plant communities overlap.',
      paper: 'light-dark(#e2e4c7, #364935)', ink: 'light-dark(#49602b, #d7ecaa)',
    },
    {
      id: 'lithos', title: 'Lithos', field: 'Geology',
      description: 'Compare rock and ice through formation, fracture and weathering.',
      paper: 'light-dark(#ecdfcc, #513e31)', ink: 'light-dark(#8d4c29, #ffd0a6)',
    },
    {
      id: 'atmos', title: 'Atmos', field: 'Atmospheres',
      description: 'Mix gases, build cloud systems and test how light travels through them.',
      paper: 'light-dark(#97b7d2, #23425f)', ink: 'light-dark(#123b5e, #c0e3ff)',
    },
    {
      id: 'planet', title: 'Planet Lab', field: 'Terrain and climate',
      description: 'Build a world from its crust to its clouds. Compare winds, seas and weather on two globes.',
      paper: 'light-dark(#b5d1dc, #20394e)', ink: 'light-dark(#204557, #b5edff)',
    },
    {
      id: 'geologist', title: 'Geologist', field: 'Landforms and strata',
      description: 'Inspect a landscape from orbit to a terrain tile. Trace faults, eruptions, impacts and drainage.',
      paper: 'light-dark(#eedbc6, #49352b)', ink: 'light-dark(#733e21, #ffd1a3)',
    },
    {
      id: 'hydros', title: 'Hydros', field: 'Liquids',
      description: 'Set waves in motion across seawater, methane lakes and molten basalt.',
      paper: 'light-dark(#c4e2df, #1e4445)', ink: 'light-dark(#095a5d, #9fe3df)',
    },
    {
      id: 'sonus', title: 'Sonus', field: 'Acoustics',
      description: 'Follow a breaking wave or a thunderclap through air, water and rock.',
      paper: 'light-dark(#ded7eb, #39314e)', ink: 'light-dark(#553a83, #d6c1ff)',
    },
    {
      id: 'animalia', title: 'Animalia', field: 'Bioacoustics',
      description: 'Track individual calls and hear which frequencies reach a distant listener.',
      paper: 'light-dark(#f1d8d1, #513039)', ink: 'light-dark(#923f4b, #ffc8b6)',
    },
    {
      id: 'orbis', title: 'Orbis', field: 'Planetary evolution',
      description: 'Follow a population from small clumps to giant planets and compare the histories of their shells.',
      paper: 'light-dark(#c6dfd9, #1d4243)', ink: 'light-dark(#144d47, #acf2db)',
    },
    {
      id: 'small', title: 'Small Bodies', field: 'Rings and visitors',
      description: 'Follow clumps of orbiting debris, carve craters into an asteroid or bring a comet close to the Sun.',
      paper: 'light-dark(#e8dacc, #433b3a)', ink: 'light-dark(#613b24, #f9dfbe)',
    },
    {
      id: 'astra', title: 'Astra', field: 'Stars',
      description: 'Compare stellar spectra, luminosities and the energy reaching a planet’s orbit.',
      paper: 'light-dark(#d5ddf2, #2c3254)', ink: 'light-dark(#414785, #c8ceff)',
    },
    {
      id: 'nebulae', title: 'Nebulae', field: 'Diffuse structures',
      description: 'Turn a ring edge-on or follow the light from embedded stars through a stellar nursery.',
      paper: 'light-dark(#f4dbcd, #492b36)', ink: 'light-dark(#7d3727, #ffd9c1)',
    },
    {
      id: 'cosmos', title: 'Cosmos', field: 'Large-scale structure',
      description: 'Trace spiral arms, galaxy clusters and the filaments surrounding cosmic voids.',
      paper: 'light-dark(#d2e1ec, #222e46)', ink: 'light-dark(#254875, #bcdfff)',
    },
  ]
  const path = id => id + '/dist/' + id + '.html'
  const href = id => id === 'geologist' ? path('planet') + '?v=10#geologist' : path(id) + '?v=10'
  const number = n => String(n).padStart(2, '0')
  const catalog = document.getElementById('catalog')
  if (catalog) {
    document.getElementById('total').textContent = number(studies.length)
    for (const [i, study] of studies.entries()) {
      const link = document.createElement('a')
      link.href = href(study.id)
      link.dataset.study = study.id
      link.style.setProperty('--paper', study.paper)
      link.style.setProperty('--ink', study.ink)
      link.innerHTML = `
        <div class="art">
          <small>${number(i + 1)} <span>${study.field}</span></small>
          <img src="previews/${study.id}.png" alt="">
        </div>
        <div class="title"><h2>${study.title}</h2><span class="arrow" aria-hidden="true">↗</span></div>
        <p>${study.description}</p>`
      catalog.append(link)
    }
    return
  }

  const nav = document.getElementById('study-nav')
  nav.innerHTML = `
    <a data-study>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M1 1h5v5H1zM10 1h5v5h-5zM1 10h5v5H1zM10 10h5v5h-5z"/></svg>
      Studies
    </a>
    <div></div>`
  const current = nav.dataset.current
  // Relative links work in a downloaded collection. A single exported file
  // or an individual study's development server links back to the public site.
  let base = 'https://splativerse.github.io/studies/'
  if (location.pathname.endsWith('/' + path(current))) base = '../../'
  else if (location.pathname.endsWith('/' + current + '/index.html')) base = '../'
  nav.querySelector('a').href = base + 'index.html'
  const list = nav.querySelector('div')
  for (const { id, title } of studies) {
    const item = document.createElement(id === current ? 'span' : 'a')
    item.textContent = title
    if (id === current) {
      item.setAttribute('aria-current', 'page')
    } else {
      item.href = base + href(id)
      item.dataset.study = id
    }
    list.append(item)
  }
  const active = list.querySelector('[aria-current]')
  if (active) list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2
})()

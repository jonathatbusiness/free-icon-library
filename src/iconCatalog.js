import { icons as lucideIcons } from 'lucide-react'
import * as featherIcons from 'react-icons/fi'
import * as heroIcons from 'react-icons/hi2'
import * as bootstrapIcons from 'react-icons/bs'
import * as tablerIcons from 'react-icons/tb'
import * as ionIcons from 'react-icons/io5'

// O catálogo é gerado a partir das exportações das bibliotecas já instaladas.
// Não é necessário listar cada ícone manualmente nem instalar dependências novas.
// MIT e ISC permitem uso comercial, respeitados os avisos de copyright/licença.
// Logotipos e marcas podem estar sujeitos a direitos adicionais.
const collections = [
  {
    key: 'lucide', label: 'Lucide', prefix: '', icons: lucideIcons,
    license: 'ISC / MIT', licenseUrl: 'https://lucide.dev/license',
  },
  {
    key: 'feather', label: 'Feather', prefix: 'Fi', icons: featherIcons,
    license: 'MIT', licenseUrl: 'https://github.com/feathericons/feather',
  },
  {
    key: 'heroicons', label: 'Heroicons 2', prefix: 'Hi', icons: heroIcons,
    license: 'MIT', licenseUrl: 'https://github.com/tailwindlabs/heroicons',
  },
  {
    key: 'bootstrap', label: 'Bootstrap', prefix: 'Bs', icons: bootstrapIcons,
    license: 'MIT', licenseUrl: 'https://github.com/twbs/icons',
  },
  {
    key: 'tabler', label: 'Tabler', prefix: 'Tb', icons: tablerIcons,
    license: 'MIT', licenseUrl: 'https://github.com/tabler/tabler-icons',
  },
  {
    key: 'ionicons', label: 'Ionicons 5', prefix: 'Io', icons: ionIcons,
    license: 'MIT', licenseUrl: 'https://github.com/ionic-team/ionicons',
  },
]

function readableName(value) {
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([a-zA-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildFamily(collection) {
  const seen = new Set()
  const records = []

  for (const [exportName, component] of Object.entries(collection.icons)) {
    if (!exportName.startsWith(collection.prefix)) continue

    const shortName = exportName.slice(collection.prefix.length)
    if (!/^[A-Z0-9][A-Za-z0-9]*$/.test(shortName)) continue

    // React Icons exporta funções; Lucide também usa componentes forwardRef.
    const isComponent = typeof component === 'function' ||
      (component && typeof component === 'object' && typeof component.render === 'function')
    if (!isComponent || seen.has(component)) continue
    seen.add(component)

    records.push({
      id: `${collection.key}-${exportName}`,
      name: readableName(shortName),
      exportName,
      component,
      family: collection.label,
      familyKey: collection.key,
      license: collection.license,
      licenseUrl: collection.licenseUrl,
    })
  }

  return records.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
}

const groups = collections.map(collection => ({
  collection,
  icons: buildFamily(collection),
}))

export const iconCatalog = groups.flatMap(group => group.icons)

export const families = groups.map(({ collection, icons }) => ({
  key: collection.key,
  label: collection.label,
  count: icons.length,
  license: collection.license,
  licenseUrl: collection.licenseUrl,
}))

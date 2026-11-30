import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../components/icons';
import { PageHeader } from '../components/ui';
import { useCanShowInstall } from '../pwa/install';

const ITEMS: { to: string; icon: IconName; title: string; text: string }[] = [
  { to: '/gastos', icon: 'receipt', title: 'Gastos', text: 'Fixos, variáveis e importação de extrato' },
  { to: '/renda', icon: 'income', title: 'Fontes de renda', text: 'Dependência, catálogo e plano de 12 meses' },
  { to: '/renda-extra', icon: 'rocket', title: 'Renda extra', text: 'Compare ideias e lance em 30 dias' },
  { to: '/patrimonio', icon: 'chart', title: 'Patrimônio e metas', text: 'Patrimônio líquido, metas e juros compostos' },
  { to: '/config', icon: 'gear', title: 'Configurações', text: 'Meus dados, casa, tema e backup' },
];

export default function More() {
  const canInstall = useCanShowInstall();
  const items = canInstall ? [...ITEMS, { to: '/instalar', icon: 'install' as IconName, title: 'Instalar app', text: 'Adicionar à tela inicial' }] : ITEMS;
  return (
    <div>
      <PageHeader title="Mais" />
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-muted animate-in">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Icon name={i.icon} />
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{i.title}</span>
                <span className="block text-xs text-muted">{i.text}</span>
              </span>
              <Icon name="arrow" className="size-5 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

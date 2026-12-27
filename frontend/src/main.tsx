import './index.css'
import './lib/install'
import { loadLocale } from './i18n'

// Le dictionnaire d'abord, les écrans ensuite : leurs textes sont traduits dès leur chargement.
void loadLocale().then(() => import('./start'))

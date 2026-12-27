import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';

/** The name of the app and the language, above everything that comes before a company is open. */
export default function Brand() {
  return <div className="bar"><span className="brand"><Icon name="mill" />Giling</span><LangSwitch /></div>;
}

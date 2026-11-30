import { useParams } from 'react-router-dom';
import { useStore } from '../../data/store';
import RutinaPanelAsistente from './RutinaPanelAsistente';
import RutinaPlan from './RutinaPlan';

/** Las rutinas nuevas y las de lista simple se arman con el asistente de un día; las que ya se armaron por días y bloques siguen en su editor. */
export default function RutinaRuta() {
  const { id = '' } = useParams();
  const { db } = useStore();
  const r = db.routines.find((x) => x.id === id);
  return r?.plan ? <RutinaPlan key={id} /> : <RutinaPanelAsistente key={id} />;
}

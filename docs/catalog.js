import { plans } from './plans.js';

const groups = {
  'Göğüs': {
    'Smith Incline Bench Press': 'Sehpayı hafif eğimli ayarla. Ayakları yere bas, kürek kemiklerini sehpaya sabitle. Barı üst göğse kontrollü indir, bilekleri dirseklerin üzerinde tut.',
    'Smith Flat Bench Press': 'Barı orta göğüs hizasına ayarla. Ayakları yere bas, kürek kemiklerini sabitle. Barı kontrollü indir ve aynı çizgide yukarı it.',
    'Machine Chest Press': 'Koltuk yüksekliğini tutacaklar göğüs hizasına gelecek şekilde ayarla. Sırtın desteğe dayalıyken ileri it ve kontrollü geri dön.',
    'Pec Deck': 'Tutacakları göğüs hizasında ayarla. Dirseklerin hafif bükülü kalsın. Kolları geniş bir yay çizerek birleştir ve yavaşça aç.',
    'Dumbbell Bench Press': 'Ayakları yere bas. Dambılları dirsekler bileklerin altında kalacak şekilde göğüs yanına indir ve kontrollü yukarı it.',
  },
  'Sırt': {
    'Chest Supported Row': 'Göğsünü desteğe yasla. Omuzları kulaklardan uzak tutarak dirsekleri geriye çek. Gövdeyi oynatmadan kolları kontrollü uzat.',
    'Lat Pulldown': 'Uylukları pedin altına sabitle. Gövdeyi hafifçe geriye al, dirsekleri aşağı çek ve barı üst göğse yaklaştır. Barı kontrollü bırak.',
    'Seated Cable Row': 'Dizleri hafif bük ve gövdeyi dik tut. Tutacağı alt kaburgalara çek. Geri dönerken gövdeyle ivme alma.',
    'Neutral Grip Pulldown': 'Avuç içleri karşılıklı tutacak kullan. Dirsekleri gövdenin yanından aşağı çek, gövde açısını koruyarak kolları yeniden uzat.',
  },
  'Ön bacak': {
    'Leg Press': 'Ayaklarını platforma tam bas. Dizlerin ayaklarla aynı yönde hareket etsin. Belin minderden ayrılmadan in ve dizleri sertçe kilitlemeden it.',
    'Leg Extension': 'Diz eklemini makinenin dönme ekseniyle hizala. Pedi ayak bileğinin biraz üstüne yerleştir. Bacakları kontrollü açıp indir.',
    'Smith Squat / Hack Squat': 'Güvenlik durdurucularını ayarla. Topuklar yerde, dizler ayaklarla aynı yönde kalsın. Gövde kontrolünü kaybetmeden alçal ve ayağa kalk.',
    'Goblet Squat': 'Ağırlığı göğsüne yakın tut. Dizleri ayaklarla aynı yönde bükerek oturur gibi alçal. Ayak tabanını yere basarak kalk.',
  },
  'Arka bacak': {
    'Seated Leg Curl': 'Dizini makine eksenine hizala, uyluk pedini sabitle. Kalçanı koltuktan kaldırmadan topukları aşağı çek ve yavaşça dön.',
    'Leg Curl': 'Dizleri makine eksenine hizala. Kalçayı sabit tutarak topukları kalçaya doğru çek. Ağırlığı kontrollü indir.',
    'Lying Leg Curl': 'Dizleri makine eksenine hizala, kalçayı pedde tut. Topukları kalçaya yaklaştır, beli kavislemeden yavaşça dön.',
  },
  'Omuz': {
    'Machine Shoulder Press': 'Tutacaklar omuz seviyesindeyken sırtını desteğe yasla. Kaburgaları öne çıkarmadan yukarı it ve kontrollü indir.',
    'Lateral Raise': 'Dirsekleri hafif bük. Dambılları gövdenin hafif önünde omuz seviyesine kadar kaldır. Omuz silkmeden indir.',
    'Cable Lateral Raise': 'Kabloyu alçak konuma al. Dirseği hafif bükülü tutarak kolu yana kaldır, omuz seviyesinden kontrollü dön.',
    'Reverse Pec Deck': 'Göğsünü desteğe yasla, tutacakları omuz hizasına ayarla. Dirseklerin açısını koruyarak kolları yana ve geriye aç.',
    'Seated Dumbbell Shoulder Press': 'Ayakları yere bas, sırtı destekle. Dambılları omuzdan yukarı it. Beldeki kavisi artırmadan kontrollü indir.',
    'Dumbbell Rear Delt Fly': 'Kalçadan hafifçe öne eğil. Sırtın sabitken dirsekleri hafif bükülü tutup kolları yana aç ve yavaşça indir.',
  },
  'Triceps': {
    'Triceps Pushdown': 'Dirsekleri gövdenin yanında sabitle. Yalnızca ön kolları hareket ettirerek tutacağı aşağı it ve kontrollü geri dön.',
    'Overhead Cable Triceps Extension': 'Dengeli bir duruş al, dirsekleri başının yanında tut. Belini geriye yaylandırmadan dirseklerini düzleştir ve kontrollü bük.',
    'Rope Pushdown': 'İpi gövdene yakın çek ve dirseklerini sabitle. Aşağıda ip uçlarını hafifçe ayır, üst kolları oynatmadan geri dön.',
  },
  'Biceps': {
    'Cable Biceps Curl': 'Dirsekleri gövdene yakın tut ve bilekleri düz bırak. Gövdeyle sallanmadan tutacağı kaldır ve yavaşça indir.',
    'Incline Dumbbell Curl': 'Eğimli sehpaya yaslan, üst kollar serbestçe aşağı sarksın. Dirseği oynatmadan dambılı kaldır ve kontrollü indir.',
    'Hammer Curl': 'Avuç içlerini birbirine bakacak şekilde tut. Dirsekler gövdeye yakınken dambılları kaldır ve kontrollü indir.',
    'Dumbbell Curl': 'Dirsekleri gövdene yakın tut. Dambılı kaldırırken avuç içini yukarı çevir ve üst kolu sallamadan indir.',
  },
  'Baldır': {
    'Calf Raise': 'Ayak önlerini platforma tam yerleştir. Topukları kontrollü indir, ardından parmak uçlarına yüksel. Hareketin alt noktasında sıçrama yapma.',
    'Seated Calf Raise': 'Dizleri pedin altına, ayak önlerini platforma yerleştir. Topukları yavaşça indir ve ayak önlerinden iterek yüksel.',
  },
  'Karın': {
    'Cable Crunch': 'Kabloyu başının yanında sabitle. Kalçayı fazla oynatmadan kaburgaları leğen kemiğine yaklaştır. Kabloyu kollarla çekme.',
    'Reverse Crunch': 'Sırtüstü yat ve dizleri bük. Salınmadan leğen kemiğini hafifçe yerden kaldır ve yavaşça indir.',
  },
};

export const catalog = Object.fromEntries(Object.entries(groups).flatMap(([group, entries]) =>
  Object.entries(entries).map(([name, guide]) => [name, { group, guide }])));

const alternatives = {
  'Cable Lateral Raise': ['Lateral Raise'],
  'Lateral Raise': ['Cable Lateral Raise'],
  'Reverse Pec Deck': ['Dumbbell Rear Delt Fly'],
  'Machine Shoulder Press': ['Seated Dumbbell Shoulder Press'],
};

export function choices(day, slot) {
  const original = plans[day].exercises[slot].name;
  return [original, ...(alternatives[original] ?? Object.keys(groups[catalog[original].group]).filter(name => name !== original))];
}

export function setName(session, id) {
  const slot = Number(id.split('-')[0]);
  return session.selected?.[slot] || plans[session.day].exercises[slot].name;
}

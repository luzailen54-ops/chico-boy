// Conservative rules: existing categories and explicit file values always take priority.
const rules:[string,RegExp][]=[
 ["Cuchillas y repuestos",/\b(cuchillas?|navajas?|blade|blades|repuestos?|cabezales?)\b/],
 ["Máquinas de corte y patilleras",/\b(maquinas? de (corte|pelar)|clipper|clippers|trimmer|trimmers|patilleras?|afeitadoras?|shaver|shavers)\b/],
 ["Tijeras",/\b(tijeras?|scissors?)\b/],
 ["Peines y cepillos",/\b(peines?|cepillos?|combs?|brush)\b/],
 ["Cuidado de la barba y afeitado",/\b(barba|beard|afeitado|after\s*shave|espuma de afeitar)\b/],
 ["Lavado y cuidado capilar",/\b(shampoo|champu|acondicionador|conditioner|mascarilla capilar|tratamiento capilar)\b/],
 ["Fijación y peinado",/\b(gel|geles|pomadas?|pomade|cera capilar|cera para (cabello|peinar)|fijador|spray para cabello)\b/],
 ["Higiene y desinfección",/\b(desinfectante|barbicide|alcohol|esterilizador|sanitizante|guantes?)\b/],
 ["Accesorios de barbería",/\b(capas?|delantales?|toallas?|pulverizadores?|atomizadores?|brochas?|porta\s*navajas?)\b/]
];
export function suggestCategory(description:string){const normalized=description.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();return rules.find(([,rule])=>rule.test(normalized))?.[0]??null;}
export function isUnclassified(category:{slug:string;name:string}){return category.slug==="importados-sin-clasificar"||/^sin clasificar(?:\s|$)/i.test(category.name);}

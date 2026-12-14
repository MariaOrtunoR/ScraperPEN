(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.LocationFilter = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isPostalCodeRow(row) {
    return Boolean(row) && row.tipo_ambito === 'cp';
  }

  function compareText(a, b) {
    return String(a).localeCompare(String(b), 'es');
  }

  function municipalitiesWithPostalData(rows) {
    return [...new Set(
      (rows || [])
        .filter(isPostalCodeRow)
        .map(row => row.municipio)
        .filter(Boolean)
    )].sort(compareText);
  }

  function postalCodesForMunicipality(rows, municipio) {
    return [...new Set(
      (rows || [])
        .filter(row => isPostalCodeRow(row) && row.municipio === municipio)
        .map(row => String(row.cp))
    )].sort();
  }

  // Devuelve siempre una pareja (municipio, cp) válida: si el CP no
  // pertenece al municipio elegido, cae al primer CP disponible.
  function resolvePostalSelection(rows, municipio, cp) {
    const municipalities = municipalitiesWithPostalData(rows);

    const selectedMunicipality = municipalities.includes(municipio)
      ? municipio
      : municipalities[0] || '';

    const postalCodes = postalCodesForMunicipality(
      rows,
      selectedMunicipality
    );

    const selectedCP = postalCodes.includes(String(cp))
      ? String(cp)
      : postalCodes[0] || '';

    return {
      municipio: selectedMunicipality,
      cp: selectedCP
    };
  }

  function postalRowsForLocation(rows, municipio, cp) {
    return (rows || [])
      .filter(row =>
        isPostalCodeRow(row) &&
        row.municipio === municipio &&
        String(row.cp) === String(cp)
      )
      .sort((a, b) => String(a.periodo).localeCompare(String(b.periodo)));
  }

  // El mapa solo conoce el CP. Si el CP existe en varios municipios se
  // mantiene el municipio actual para no mezclar ubicaciones homónimas.
  function locationForPostalCode(rows, cp, preferredMunicipality) {
    const municipalities = municipalitiesWithPostalData(rows)
      .filter(municipio =>
        postalCodesForMunicipality(rows, municipio).includes(String(cp))
      );

    if (!municipalities.length) return null;

    return {
      municipio: municipalities.includes(preferredMunicipality)
        ? preferredMunicipality
        : municipalities[0],
      cp: String(cp)
    };
  }

  return {
    municipalitiesWithPostalData,
    postalCodesForMunicipality,
    resolvePostalSelection,
    postalRowsForLocation,
    locationForPostalCode
  };
});

import { describe, expect, it } from 'vitest';
import { capitalizarNombre, coincideNombre, nombreCompleto, partirNombre, primerNombre } from './nombres';

describe('capitalizarNombre', () => {
  it('sube la inicial de cada palabra y baja el resto', () => {
    expect(capitalizarNombre('maría del CARMEN')).toBe('María Del Carmen');
    expect(capitalizarNombre('LUCAS LINDSTROM')).toBe('Lucas Lindstrom');
  });
  it('arregla espacios de más', () => {
    expect(capitalizarNombre('  nicolás   andrés ')).toBe('Nicolás Andrés');
  });
  it('sube la inicial después de guion y apóstrofo, como la base', () => {
    expect(capitalizarNombre('ana-maría')).toBe('Ana-María');
    expect(capitalizarNombre("d'angelo")).toBe("D'Angelo");
  });
  it('maneja la ñ y las tildes', () => {
    expect(capitalizarNombre('ÑANDÚ')).toBe('Ñandú');
  });
  it('vacío queda vacío', () => {
    expect(capitalizarNombre('   ')).toBe('');
  });
});

describe('nombreCompleto', () => {
  it('arma «Apellido, Nombre»', () => {
    expect(nombreCompleto('TRAVERSARO', 'nicolás')).toBe('Traversaro, Nicolás');
  });
  it('sin apellido es solo el nombre', () => {
    expect(nombreCompleto(null, 'Maximiliano')).toBe('Maximiliano');
    expect(nombreCompleto('', 'Maximiliano')).toBe('Maximiliano');
  });
});

describe('partirNombre', () => {
  it('la última palabra es el apellido', () => {
    expect(partirNombre('Nicolas Traversaro')).toEqual({ apellido: 'Traversaro', nombre: 'Nicolas' });
    expect(partirNombre('Maria Candelaria Tabernero')).toEqual({ apellido: 'Tabernero', nombre: 'Maria Candelaria' });
  });
  it('una sola palabra queda como nombre', () => {
    expect(partirNombre('Maximiliano')).toEqual({ apellido: '', nombre: 'Maximiliano' });
  });
});

describe('primerNombre', () => {
  it('usa el nombre de pila si está', () => {
    expect(primerNombre({ firstName: 'Nicolás Andrés', name: 'Traversaro, Nicolás Andrés' })).toBe('Nicolás');
  });
  it('lee «Apellido, Nombre» si no hay nombre de pila', () => {
    expect(primerNombre({ name: 'Traversaro, Nicolás' })).toBe('Nicolás');
  });
  it('en un nombre viejo sin separar toma la primera palabra', () => {
    expect(primerNombre({ name: 'Nicolas Traversaro' })).toBe('Nicolas');
  });
});

describe('coincideNombre', () => {
  it('encuentra por apellido, por nombre o por los dos en cualquier orden', () => {
    const n = 'Traversaro, Nicolás';
    expect(coincideNombre(n, 'traversaro')).toBe(true);
    expect(coincideNombre(n, 'nicolas')).toBe(true);
    expect(coincideNombre(n, 'nicolas traversaro')).toBe(true);
    expect(coincideNombre(n, 'Traversaro, Nicolas')).toBe(true);
  });
  it('no encuentra si falta una palabra', () => {
    expect(coincideNombre('Traversaro, Nicolás', 'nicolas perez')).toBe(false);
  });
  it('una búsqueda vacía coincide con todo', () => {
    expect(coincideNombre('Traversaro, Nicolás', '  ')).toBe(true);
  });
});

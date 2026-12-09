# Política de trabajo y respaldo

## Ubicaciones oficiales

- **Versión de trabajo:** esta carpeta, `serviportones-orders-recovery`.
- **Respaldo estable:** `serviportones-orders-recovery-backup-stable-20261208`, en la misma carpeta padre.
- **Copias anteriores:** archivadas en `C:\Users\Nexor\Documents\Codex\_archive\serviportones-locales-20261208`.

## Flujo para cada cambio

1. Hacer el cambio solo en la versión de trabajo.
2. Validar las funciones relacionadas y revisar las áreas que deban permanecer estables.
3. Si la validación falla o aparece una regresión, corregir o revertir el cambio. No tocar el respaldo estable.
4. Cuando el cambio esté validado, preparar una copia temporal del proyecto de trabajo, comparar archivos y contenido, y solo entonces reemplazar el respaldo estable.
5. Conservar el respaldo anterior en el archivo antes de actualizarlo, de modo que siempre exista un punto de retorno.

No abrir ni modificar las copias archivadas como proyectos de trabajo. El respaldo se mantiene separado y no se edita directamente.

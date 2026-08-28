# Ficha de Chrome Web Store: curtu

Fuente para completar y actualizar la ficha. El publicador visible es `curtu` y el contacto es `soporte@curtu.link`.

> **Divulgación destacada antes de instalar:** cuando eliges una opción de curtu en el menú contextual, la extensión envía por HTTPS la URL completa que elegiste, incluidos ruta, parámetros y fragmento, al servicio de curtu alojado por Contabo. curtu también envía esa URL completa a Google Web Risk para comprobar amenazas conocidas. La URL y los datos esenciales se conservan para operar y proteger el enlace; su vencimiento no los elimina automáticamente.

## Texto de la ficha

| Campo                         | Valor                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Nombre                        | curtu: acortador de enlaces                                                      |
| Resumen                       | Acorta enlaces desde el menú contextual y copia automáticamente el enlace corto. |
| Categoría sugerida            | Productividad                                                                    |
| Idioma principal              | Español                                                                          |
| Sitio web                     | https://curtu.link/                                                              |
| URL de política de privacidad | https://curtu.link/app/privacidad                                                |
| URL de soporte                | No definida; usar el correo de soporte si el panel no exige una URL              |
| Correo de soporte             | soporte@curtu.link                                                               |

### Descripción detallada

**Antes de instalar:** al usar una opción de curtu, la extensión envía por HTTPS la URL completa que elegiste, incluidos ruta, parámetros y fragmento, al servicio de curtu alojado por Contabo. curtu envía esa URL completa a Google Web Risk para comprobar amenazas conocidas. No acortes una URL privada o sensible que no quieras enviar y conservar.

curtu acorta enlaces sin interrumpir lo que estás haciendo.

Haz clic con el botón derecho sobre un enlace y elige «Acortar enlace con curtu». También puedes seleccionar una URL HTTP o HTTPS completa y usar la opción correspondiente del menú contextual. La extensión envía la URL completa que elegiste al servicio de curtu para crear el enlace, y curtu la envía a Google Web Risk para comprobar posibles coincidencias con amenazas conocidas. Después copia el enlace corto al portapapeles y muestra el resultado en una notificación.

La extensión se limita a este flujo. El icono abre una divulgación de privacidad y no transmite datos. La extensión no necesita una cuenta, no inserta scripts en las páginas, no lee cookies, no observa tu navegación en segundo plano y no guarda datos en el almacenamiento persistente del navegador. Cada envío requiere una acción explícita en el menú contextual.

El servicio conserva la URL de destino y los datos necesarios para mantener el enlace. El enlace vence en la fecha indicada al crearlo, pero el vencimiento no borra esos datos. Los enlaces creados por la extensión son anónimos y su creador no dispone de una función para eliminarlos. Consulta la política de privacidad para conocer el tratamiento de direcciones IP, los proveedores que reciben datos y los periodos de conservación aplicables.

### Propósito único

Permitir que una persona acorte una URL HTTP o HTTPS elegida explícitamente desde el menú contextual y copie el enlace corto resultante.

## Justificación de permisos

| Permiso                | Justificación para el panel                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contextMenus`         | Añade las opciones para acortar un enlace o una URL seleccionada. Es la única forma de iniciar el flujo.                                                     |
| `clipboardWrite`       | Copia automáticamente el enlace corto devuelto por curtu.                                                                                                    |
| `offscreen`            | Crea temporalmente un documento fuera de pantalla para copiar el enlace desde el proceso en segundo plano de Manifest V3. Se cierra después de cada intento. |
| `notifications`        | Informa si el enlace se creó y copió o si ocurrió un error.                                                                                                  |
| `https://curtu.link/*` | Permite la comunicación cifrada únicamente con el servicio de curtu. No se solicitan permisos para otros dominios.                                           |

## Código remoto

**Declaración:** No, la extensión no usa código remoto.

El paquete contiene todo el código que ejecuta la extensión. La comunicación cifrada con el servicio de curtu intercambia datos, no código ejecutable.

## Declaración de datos

### Categorías

- **Contenido de sitios web:** URL completa elegida, incluidos ruta, parámetros y fragmento.
- **Actividad de navegación:** dominio y URL con los que la persona interactúa al iniciar el acortamiento.
- No declarar cookies, información de autenticación ni almacenamiento persistente del navegador.

### Finalidad y terceros

- El envío ocurre solo después de una acción explícita en el menú contextual.
- La extensión omite credenciales y cookies y no usa almacenamiento persistente del navegador.
- curtu usa la URL y los datos técnicos para crear, resolver y proteger el enlace y limitar abusos.
- Google Web Risk recibe la URL de destino completa para comprobar malware, ingeniería social y software no deseado.
- Contabo aloja curtu y procesa la URL, el enlace corto, la dirección IP y los datos técnicos necesarios para operar y proteger el servicio.
- Fastmail procesa únicamente los mensajes enviados a `soporte@curtu.link`, la dirección del remitente y los datos técnicos necesarios para entregar y responder la consulta; no participa en el acortamiento anónimo.
- curtu no vende estos datos ni los usa para publicidad, perfilado, evaluación crediticia o fines ajenos al propósito declarado y su protección contra abuso.
- Las redirecciones de enlaces anónimos no alimentan las estadísticas mostradas a titulares de cuentas, aunque pueden generar registros técnicos ordinarios del servicio.

## Conservación

- La fecha de vencimiento desactiva la redirección, pero no elimina automáticamente la URL ni los datos del enlace.
- El creador anónimo no dispone de una función para eliminar el enlace.
- Los contadores seudónimos de abuso se depuran periódicamente, sin un plazo público fijo.
- El resultado de reputación no tiene eliminación automática; ciertos datos técnicos temporales de la revisión se depuran después de 90 días.
- Los registros técnicos no tienen un plazo público único de conservación.

## Checklist de carga

- [ ] Ejecutar `npm test`, `npm run validate` y dos veces `npm run package`; confirmar que ambos ZIP tienen el mismo SHA-256.
- [ ] Cargar `dist/curtu-extension-0.1.0.zip` y confirmar que `manifest.json` está en la raíz.
- [ ] Copiar desde este documento el texto de ficha, propósito, permisos, código remoto y declaraciones de datos.
- [ ] Desplegar la política y verificar públicamente `https://curtu.link/app/privacidad` antes de colocarla en la ficha.
- [ ] Confirmar que ficha, panel y política coinciden en categorías, finalidades, terceros y conservación antes de certificar el Uso Limitado.
- [ ] Capturar el paquete real siguiendo `store-assets/README.md`; no usar mocks ni incluir datos personales.
- [ ] Probar el ZIP final en un perfil limpio de Chrome antes de enviarlo a revisión.
- [ ] Revisar la vista previa de la ficha en escritorio y confirmar que no haya texto truncado ni afirmaciones distintas de la política.

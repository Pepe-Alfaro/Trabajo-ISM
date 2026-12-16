# Trabajo-ISM
-- Participantes --   
Elías Martínez López   
Carlos Chaves Romero     
Marcos Palomero García    
Jorge Muñiz Madassery     
José Alfaro Gómez    
Aitor Platas Rodriguez

## Probarla en local

Solo hace falta Docker Desktop, con tu distro activada en Settings > Resources > WSL integration. Desde WSL:

```bash
git clone https://github.com/Pepe-Alfaro/Trabajo-ISM.git && cd Trabajo-ISM
bash start.sh
```

Levanta la base de datos, la API y la app, y muestra un QR para abrirla en Expo Go con el móvil en la misma wifi. Crea una cuenta desde la propia app. Si cambias código o de wifi, vuelve a ejecutarlo.

`bash start.sh stop` la para, `logs` enseña los logs y `reset` borra los datos.

## Tests

Backend, con la base de datos levantada (usa una aparte, `<POSTGRES_DB>_test`):

```bash
cd backend && docker compose up -d --wait db && uv run pytest
```

Frontend:

```bash
cd frontend && npm ci && npm test
```

`npm run test:coverage` enseña la cobertura. `npm run typecheck` y `npm run lint` revisan tipos y estilo.

## Despliegue

Con Docker y Caddy en el servidor, y el dominio apuntando a su IP:

```bash
git clone https://github.com/Pepe-Alfaro/Trabajo-ISM.git && cd Trabajo-ISM
cp .env.prod.example .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/; s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
docker compose -f docker-compose.prod.yml up -d --build --wait
```

La API queda en `127.0.0.1:8010` y la app en `127.0.0.1:8011`. El proxy del servidor debe mandar `/api/*` a la primera y el resto a la segunda. Si cambia el dominio, hay que actualizarlo en `.env` y volver a construir.

La app se abre en Expo Go (SDK 58) con `exps://lift.jmuniz.es`.

Para actualizar: `git pull` y el mismo `docker compose ... up -d --build --wait`. Los datos se conservan; `down -v` los borra.

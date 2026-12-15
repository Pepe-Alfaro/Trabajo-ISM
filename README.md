# Trabajo-ISM
-- Participantes --   
Elías Martínez López   
Carlos Chaves Romero     
Marcos Palomero García    
Jorge Muñiz Madassery     
José Alfaro Gómez    
Aitor Platas Rodriguez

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

FROM ocaml/opam:alpine-ocaml-5.2
USER root
RUN apk add --no-cache postgresql-dev postgresql-client libffi-dev openssl-dev gmp-dev pkgconf linux-headers libev-dev
USER opam
WORKDIR /home/opam/app
# dependency layer: the usual web/DB libraries, cached across steps
RUN opam update -y && opam install -y --no-depexts dune dream caqti caqti-lwt caqti-driver-postgresql yojson ppx_deriving_yojson ppx_yojson_conv lwt_ppx
COPY --chown=opam:opam . .
# static checks in the build (verify): dune build, dev profile = strict warnings
RUN opam exec -- dune build 2>&1
EXPOSE 3000
ENV PORT=3000
CMD ["sh","-c","until pg_isready -d \"$DATABASE_URL\" -q; do sleep 1; done; exec opam exec -- dune exec --display=quiet bin/main.exe"]
